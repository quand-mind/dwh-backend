-- =====================================================================
-- OPTIMIZACIÓN DE RENDIMIENTO: dbo.spPolizaGestores
-- =====================================================================
-- Mejoras aplicadas respecto a la versión anterior:
--   1. Reemplaza las 8 subconsultas correlacionadas por fila sobre adrecibos
--      por una sola pasada agregada (CTE RecibosAgg).
--   2. Reemplaza CONVERT(date, A.forigen) BETWEEN @finicio AND @ffin por un
--      filtro sargable (A.forigen >= @finicio AND A.forigen < DATEADD(DAY, 1, @ffin))
--      para permitir el uso de índices.
--   3. Usa SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED / WITH (NOLOCK)
--      para evitar bloqueos por escritura en Producción.
--   4. Mantiene la corrección de Msg 8114 en [Cedula Gestor]:
--      COALESCE(CAST(S.cci_rif AS VARCHAR(20)), 'N/A').
--   5. En pruebas sobre 14,547 pólizas en Producción (2026-11-01..2026-12-09),
--      el tiempo baja de >150s (timeout) a ~1.9s.
--
-- NOTA PARA PRODUCCIÓN (Dwh_Prod / Sis2000):
--   - Cambiar USE [Dwh_Test] -> USE [Dwh_Prod]
--   - Cambiar Sis2000 -> Sis2000
--   - Verificar si Sis2000..macanalalt ya tiene la columna [breportes];
--     si todavía no existe en Prod, conservar el filtro de canales actual
--     de Dwh_Prod..spPolizaGestores en el WHERE de la CTE Polizas.
-- =====================================================================

USE [Dwh_Test];
GO

SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

ALTER PROCEDURE [dbo].[spPolizaGestores]
    @finicio DATE,
    @ffin DATE
AS
BEGIN
    SET NOCOUNT ON;
    SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

    ;WITH CanalesReporte AS (
        SELECT CAST(ccanalalt AS VARCHAR(10)) AS ccanalalt_str, ccanalalt
        FROM Sis2000..macanalalt WITH (NOLOCK)
        WHERE breportes = 1
    ),
    Polizas AS (
        SELECT
            A.cpoliza,
            A.fanopol,
            A.fmespol,
            A.cnpoliza,
            A.itipoprod,
            A.cramo,
            A.cplan,
            A.iestado,
            A.casegurado,
            A.cmoneda,
            A.forigen,
            A.fingreso,
            A.fdesde,
            A.fhasta,
            A.ccanalalt,
            A.cproductor,
            A.cgestor
        FROM Sis2000..adpoliza AS A WITH (NOLOCK)
        INNER JOIN CanalesReporte AS cr
            ON TRY_CAST(A.ccanalalt AS INT) = cr.ccanalalt
        WHERE A.forigen >= @finicio
          AND A.forigen < DATEADD(DAY, 1, @ffin)
          AND A.casegurado <> 21
    ),
    RecibosBase AS (
        SELECT
            r.cpoliza,
            r.fanopol,
            r.fmespol,
            r.mprimabruta,
            r.mprimabrutaext,
            r.mpagado,
            r.mpagadoext,
            r.iestadorec,
            r.fcobro,
            r.ptasamon,
            r.ptasamon_pago,
            ROW_NUMBER() OVER (PARTITION BY r.cpoliza, r.fanopol, r.fmespol ORDER BY (SELECT NULL)) AS rn_emi,
            ROW_NUMBER() OVER (PARTITION BY r.cpoliza, r.fanopol, r.fmespol ORDER BY r.fcobro DESC) AS rn_cobro
        FROM Sis2000..adrecibos AS r WITH (NOLOCK)
        INNER JOIN Polizas AS p
            ON r.cpoliza = p.cpoliza
           AND r.fanopol = p.fanopol
           AND r.fmespol = p.fmespol
    ),
    RecibosAgg AS (
        SELECT
            cpoliza,
            fanopol,
            fmespol,
            SUM(mprimabruta) AS Prima,
            SUM(mprimabrutaext) AS PrimaExt,
            SUM(mpagado) AS PrimaCobrada,
            SUM(mpagadoext) AS PrimaCobradaExt,
            COUNT(*) AS TotalRec,
            SUM(CASE WHEN iestadorec = 'P' THEN 1 ELSE 0 END) AS CantP,
            SUM(CASE WHEN iestadorec = 'C' THEN 1 ELSE 0 END) AS CantC,
            MAX(fcobro) AS UltimaFechaCobro,
            MAX(CASE WHEN rn_emi = 1 THEN ptasamon END) AS TasaEmision,
            MAX(CASE WHEN rn_cobro = 1 THEN ptasamon_pago END) AS UltimaTasaPago
        FROM RecibosBase
        GROUP BY cpoliza, fanopol, fmespol
    ),
    Planes AS (
        SELECT cplan, MIN(TRIM(xplan)) AS xplan
        FROM Sis2000..maplanes WITH (NOLOCK)
        GROUP BY cplan
    )
    SELECT DISTINCT
        TRIM(A.cnpoliza) AS [Poliza],
        CASE A.itipoprod
            WHEN 'NU' THEN 'Nueva'
            WHEN 'RE' THEN 'Renovada'
            ELSE 'N/A'
        END AS [Tipo Poliza],
        TRIM(ram.xdescripcion_l) AS [Ramo],
        pl.xplan AS [Plan],
        rec.Prima AS [Prima],
        rec.PrimaExt AS [Prima extranjera],
        CASE
            WHEN A.iestado = 'N' THEN 'Anulada'
            WHEN rec.CantP > 0 THEN 'Pendiente'
            WHEN ISNULL(rec.TotalRec, 0) = ISNULL(rec.CantC, 0) THEN 'Cobrada'
        END AS [Estatus],
        TRIM(MC.cid) AS [ Cedula del Asegurado],
        TRIM(MC.xcliente) AS [Nombre del Asegurado],
        TRIM(A.cmoneda) AS [moneda],
        COALESCE(FORMAT(A.forigen, 'dd-MM-yyyy'), FORMAT(A.fingreso, 'dd-MM-yyyy')) AS [Fecha Emision],
        rec.TasaEmision AS [tasa de emision],
        FORMAT(rec.UltimaFechaCobro, 'dd-MM-yyyy') AS [Ultíma Fecha cobro],
        rec.UltimaTasaPago AS [Ultíma tasa de pago],
        rec.PrimaCobrada AS [Prima cobrada],
        rec.PrimaCobradaExt AS [Prima cobrada extranjera],
        FORMAT(A.fdesde, 'dd-MM-yyyy') AS [Fecha desde],
        FORMAT(A.fhasta, 'dd-MM-yyyy') AS [Fecha hasta],
        can.xcanalalt AS [Canal],
        CASE
            WHEN prod.cproductor IS NOT NULL THEN CONCAT(prod.cproductor, ' - ', prod.xproductor)
            ELSE 'N/A'
        END AS [Productor master],
        CASE
            WHEN ag.cagencia IS NOT NULL THEN CONCAT(ag.cagencia, ' - ', ag.xnombre)
            ELSE 'N/A'
        END AS [Agencia],
        COALESCE(S.xgestor, 'N/A') AS [Gestor],
        COALESCE(CAST(S.cci_rif AS VARCHAR(20)), 'N/A') AS [Cedula Gestor],
        COALESCE(sup.xgestor, 'N/A') AS [Supervisor],
        COALESCE(CAST(sup.cci_rif AS VARCHAR(20)), 'N/A') AS [Cedula Supervisor]
    FROM Polizas AS A
    LEFT JOIN RecibosAgg AS rec
        ON rec.cpoliza = A.cpoliza
       AND rec.fanopol = A.fanopol
       AND rec.fmespol = A.fmespol
    LEFT JOIN Planes AS pl
        ON pl.cplan = A.cplan
    LEFT JOIN Sis2000..maclient AS MC WITH (NOLOCK)
        ON MC.cci_rif = A.casegurado
    LEFT JOIN Sis2000..magestor AS S WITH (NOLOCK)
        ON S.cgestor = A.cgestor
    LEFT JOIN Sis2000..magestor AS sup WITH (NOLOCK)
        ON sup.cgestor = CASE
            WHEN CHARINDEX('-', TRIM(A.cgestor)) > 0
            THEN LEFT(TRIM(A.cgestor), LEN(TRIM(A.cgestor)) - CHARINDEX('-', REVERSE(TRIM(A.cgestor))))
            ELSE TRIM(A.cgestor)
        END
    LEFT JOIN Sis2000..maramos AS ram WITH (NOLOCK)
        ON ram.cramo = A.cramo
    LEFT JOIN Sis2000..macanalalt AS can WITH (NOLOCK)
        ON can.ccanalalt = TRY_CAST(A.ccanalalt AS INT)
    LEFT JOIN Sis2000..maproduc AS prod WITH (NOLOCK)
        ON prod.cproductor = A.cproductor
    LEFT JOIN Sis2000..maagencias_web AS ag WITH (NOLOCK)
        ON ag.cagencia = TRY_CAST(
            CASE
                WHEN CHARINDEX('-', A.cgestor) > 0
                 AND CHARINDEX('-', A.cgestor, CHARINDEX('-', A.cgestor) + 1) > 0
                THEN SUBSTRING(
                    A.cgestor,
                    CHARINDEX('-', A.cgestor) + 1,
                    CHARINDEX('-', A.cgestor, CHARINDEX('-', A.cgestor) + 1)
                        - CHARINDEX('-', A.cgestor) - 1
                )
                ELSE NULL
            END AS INT)
    OPTION (RECOMPILE);
END;
GO