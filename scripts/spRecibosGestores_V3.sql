-- =====================================================================
-- OPTIMIZACIÓN DE RENDIMIENTO: dbo.spRecibosGestores_V3
-- =====================================================================
-- Mejoras aplicadas respecto a la versión anterior:
--   1. Materializa el universo filtrado en #Base usando SQL dinámico
--      100% parametrizado (sp_executesql) que incluye ÚNICAMENTE los
--      filtros no nulos y un filtro de fecha sargable directo sobre
--      r.fcobro / r.fanulacion / r.fdesde (sin CASE ni CONVERT(date,...)).
--   2. Agrega Cobertura (adpolcob) y PagoInfo (cbreporte_pago) ÚNICAMENTE
--      para los recibos/transacciones presentes en #Base, en lugar de
--      agrupar las tablas completas.
--   3. Usa SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED y WITH (NOLOCK)
--      para evitar bloqueos por escritura en Producción.
--   4. Usa TRY_CAST en ccanalalt, productor_codigo y agencia_codigo, y
--      mantiene Cedula_Gestor como VARCHAR(20) ('N/A' si es NULL).
--   5. Calcula dias_vigencia y dias_transcurridos una sola vez por fila
--      con CROSS APPLY en lugar de repetir DATEDIFF 8 veces.
--
-- NOTA PARA PRODUCCIÓN (Dwh_Prod / Sis2000):
--   - Cambiar USE [Dwh_Test] -> USE [Dwh_Prod]
--   - Cambiar Sis2000 -> Sis2000
--   - Verificar si Sis2000..macanalalt ya tiene la columna [breportes];
--     si todavía no existe en Prod, conservar el filtro de canales actual
--     de Dwh_Prod..spRecibosGestores_V3.
-- =====================================================================

USE [Dwh_Test];
GO

SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

ALTER PROCEDURE [dbo].[spRecibosGestores_V3]
    @estado CHAR(4),
    @fdesdePol DATE,
    @fhastaPol DATE,
    @ramo INT,
    @productor INT,
    @canal VARCHAR(10),
    @moneda VARCHAR(4),
    @poliza CHAR(30),
    @cliente NUMERIC(11,0),
    @acreedor NUMERIC(11,0),
    @asegurado NUMERIC(11,0),
    @beneficiario NUMERIC(11,0),
    @tomador NUMERIC(11,0)
AS
BEGIN
    SET NOCOUNT ON;
    SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

    DECLARE @fhastaExcl DATE = CASE WHEN @fhastaPol IS NOT NULL THEN DATEADD(DAY, 1, @fhastaPol) ELSE NULL END;

    -- 1. Crear tabla temporal #Base con estructura exacta (solo filas que cumplen filtros)
    SELECT TOP (0)
        p.cpoliza,
        p.cnpoliza,
        p.fmespol,
        p.fanopol,
        p.cramo,
        p.itipoprod,
        p.cplan,
        p.fdesde AS fdesde_pol,
        p.fhasta AS fhasta_pol,
        p.ctenedor,
        p.casegurado,
        p.cbeneficiario,
        p.cacreedor,
        p.cmoneda AS cmoneda_pol,
        p.cnpoliza_rel,
        p.xobserva,
        p.ccanalalt AS ccanalalt_pol,

        r.crecibo,
        r.cnrecibo,
        r.fdesde,
        r.fhasta,
        r.fcobro,
        r.fdevolucion,
        r.femision,
        r.fingreso,
        r.fanulacion,
        r.iestadorec,
        r.itiporec,
        r.cproductor,
        r.cmoneda,
        r.ccanalalt,
        r.cdoccob,
        r.ptasamon,
        r.ptasamon_pago,
        r.msumabruta,
        r.msumabrutaext,
        r.mprimabruta,
        r.mprimabrutaext,
        r.mgastos,
        r.motrosgas,
        r.mgastosext,
        r.motrosgasext,
        r.mpagado,
        r.mpagadoext,
        r.pcomision,
        r.mcomision,
        r.mcomisionext,
        r.mpret,
        r.mpretext,
        r.mpfp,
        r.mpfpext,
        r.mpcedida,
        r.mpcedidaext,
        r.ctipocanal,
        r.cgestor
    INTO #Base
    FROM Sis2000..adpoliza AS p WITH (NOLOCK)
    INNER JOIN Sis2000..adrecibos AS r WITH (NOLOCK) ON 1 = 0;

    DECLARE @sql NVARCHAR(MAX) = N'
    INSERT INTO #Base
    SELECT
        p.cpoliza, p.cnpoliza, p.fmespol, p.fanopol, p.cramo, p.itipoprod, p.cplan,
        p.fdesde, p.fhasta, p.ctenedor, p.casegurado, p.cbeneficiario, p.cacreedor,
        p.cmoneda, p.cnpoliza_rel, p.xobserva, p.ccanalalt,
        r.crecibo, r.cnrecibo, r.fdesde, r.fhasta, r.fcobro, r.fdevolucion,
        r.femision, r.fingreso, r.fanulacion, r.iestadorec, r.itiporec,
        r.cproductor, r.cmoneda, r.ccanalalt, r.cdoccob, r.ptasamon, r.ptasamon_pago,
        r.msumabruta, r.msumabrutaext, r.mprimabruta, r.mprimabrutaext,
        r.mgastos, r.motrosgas, r.mgastosext, r.motrosgasext,
        r.mpagado, r.mpagadoext, r.pcomision, r.mcomision, r.mcomisionext,
        r.mpret, r.mpretext, r.mpfp, r.mpfpext, r.mpcedida, r.mpcedidaext,
        r.ctipocanal, r.cgestor
    FROM Sis2000..adrecibos AS r WITH (NOLOCK)
    INNER JOIN Sis2000..adpoliza AS p WITH (NOLOCK)
        ON  r.cpoliza = p.cpoliza
        AND r.fmespol = p.fmespol
        AND r.fanopol = p.fanopol
    INNER JOIN Sis2000..macanalalt AS can_filtro WITH (NOLOCK)
        ON  TRY_CAST(p.ccanalalt AS INT) = can_filtro.ccanalalt
        AND can_filtro.breportes = 1
    WHERE 1 = 1';

    -- Filtro por estado
    IF @estado IS NOT NULL
    BEGIN
        IF @estado = 'D'
            SET @sql += N' AND r.itiporec = ''D''';
        ELSE
            SET @sql += N' AND r.iestadorec = @estado';
    END

    -- Filtro de fechas sargable sobre la columna exacta según @estado
    DECLARE @dateCol NVARCHAR(30) =
        CASE
            WHEN @estado = 'C' THEN N'r.fcobro'
            WHEN @estado = 'A' THEN N'r.fanulacion'
            ELSE N'r.fdesde'
        END;

    IF @fdesdePol IS NOT NULL
        SET @sql += N' AND ' + @dateCol + N' >= @fdesdePol';
    IF @fhastaExcl IS NOT NULL
        SET @sql += N' AND ' + @dateCol + N' < @fhastaExcl';

    -- Filtros opcionales (solo se agregan cuando no son NULL)
    IF @poliza IS NOT NULL       SET @sql += N' AND p.cnpoliza = @poliza';
    IF @productor IS NOT NULL    SET @sql += N' AND r.cproductor = @productor';
    IF @ramo IS NOT NULL         SET @sql += N' AND p.cramo = @ramo';
    IF @cliente IS NOT NULL      SET @sql += N' AND (r.cacreedor = @cliente OR r.casegurado = @cliente OR r.cbeneficiario = @cliente OR r.ctenedor = @cliente)';
    IF @acreedor IS NOT NULL     SET @sql += N' AND r.cacreedor = @acreedor';
    IF @asegurado IS NOT NULL    SET @sql += N' AND r.casegurado = @asegurado';
    IF @beneficiario IS NOT NULL SET @sql += N' AND r.cbeneficiario = @beneficiario';
    IF @tomador IS NOT NULL      SET @sql += N' AND r.ctenedor = @tomador';
    IF @moneda IS NOT NULL       SET @sql += N' AND r.cmoneda LIKE ''%'' + @moneda + ''%''';
    IF @canal IS NOT NULL        SET @sql += N' AND r.ccanalalt = @canal';

    SET @sql += N' OPTION (RECOMPILE)';

    EXEC sp_executesql
        @sql,
        N'@estado CHAR(4), @fdesdePol DATE, @fhastaExcl DATE, @ramo INT, @productor INT, @canal VARCHAR(10), @moneda VARCHAR(4), @poliza CHAR(30), @cliente NUMERIC(11,0), @acreedor NUMERIC(11,0), @asegurado NUMERIC(11,0), @beneficiario NUMERIC(11,0), @tomador NUMERIC(11,0)',
        @estado = @estado,
        @fdesdePol = @fdesdePol,
        @fhastaExcl = @fhastaExcl,
        @ramo = @ramo,
        @productor = @productor,
        @canal = @canal,
        @moneda = @moneda,
        @poliza = @poliza,
        @cliente = @cliente,
        @acreedor = @acreedor,
        @asegurado = @asegurado,
        @beneficiario = @beneficiario,
        @tomador = @tomador;

    CREATE NONCLUSTERED INDEX IX_Base_crecibo ON #Base (crecibo);
    CREATE NONCLUSTERED INDEX IX_Base_cdoccob ON #Base (cdoccob) WHERE cdoccob IS NOT NULL;

    -- 2. Agregar Cobertura y PagoInfo SOLO para los recibos/transacciones presentes en #Base
    ;WITH RecibosUnicos AS
    (
        SELECT DISTINCT crecibo FROM #Base
    ),
    Cobertura AS
    (
        SELECT
            pc.crecibo,
            tipo_de_cobertura =
                CASE
                    WHEN MAX(CASE WHEN pc.cramo = 18 AND pc.ccober = '1' THEN 1 ELSE 0 END) = 1 THEN 'Cobertura Amplia'
                    WHEN MAX(CASE WHEN pc.cramo = 18 AND pc.ccober = '2' THEN 1 ELSE 0 END) = 1 THEN 'Perdida Total'
                    WHEN MAX(CASE WHEN pc.cramo = 18 THEN 1 ELSE 0 END) = 1 THEN 'R.C.V'
                    ELSE 'N/A'
                END
        FROM Sis2000..adpolcob AS pc WITH (NOLOCK)
        INNER JOIN RecibosUnicos AS ru
            ON ru.crecibo = pc.crecibo
        GROUP BY pc.crecibo
    ),
    TransaccionesUnicas AS
    (
        SELECT DISTINCT cdoccob
        FROM #Base
        WHERE cdoccob IS NOT NULL AND cdoccob <> 0
    ),
    PagoInfo AS
    (
        SELECT
            cp.ctransaccion,
            STRING_AGG(TRIM(cp.xreferencia), ' / ') AS referencia,
            STRING_AGG(TRIM(mb.xbanco), ' / ') AS banco_destino
        FROM Sis2000..cbreporte_pago AS cp WITH (NOLOCK)
        INNER JOIN TransaccionesUnicas AS tu
            ON tu.cdoccob = cp.ctransaccion
        LEFT JOIN Sis2000..mabanco AS mb WITH (NOLOCK)
            ON mb.cbanco = cp.cbanco_destino
        GROUP BY cp.ctransaccion
    )
    SELECT
        TRIM(b.cnpoliza) AS [Poliza],
        TRIM(ramo.xdescripcion_l) AS [Descripcion_Ramo],
        TRIM(COALESCE(
            CASE WHEN b.cramo = 18 THEN plan_auto.xplan ELSE plan_per.xplan END,
            'N/A'
        )) AS [Descripcion_Plan],
        CONVERT(VARCHAR(10), COALESCE(b.femision, b.fingreso), 103) AS [Fecha_Emision_Rec],
        CONVERT(VARCHAR(10), b.fdesde_pol, 103) AS [Fecha_desde_Pol],
        CONVERT(VARCHAR(10), b.fhasta_pol, 103) AS [Fecha_hasta_Pol],

        TRIM(tom.cid) AS [Cedula_Tomador],
        TRIM(tom.xcliente) AS [Nombre_del_Tomador],
        TRIM(aseg.cid) AS [Cedula_Asegurado],
        TRIM(aseg.xcliente) AS [Nombre_Asegurado],

        TRIM(mon.xdescripcion_l) AS [Moneda],
        b.cnrecibo AS [Nro_Recibo],
        CONVERT(VARCHAR(10), b.fdesde, 103) AS [Fecha_desde_Recibo],
        CONVERT(VARCHAR(10), b.fhasta, 103) AS [Fecha_hasta_Recibo],

        CASE b.iestadorec
            WHEN 'P' THEN 'Pendiente'
            WHEN 'C' THEN 'Cobrado'
            WHEN 'A' THEN 'Anulado'
            WHEN 'S' THEN 'Suspendido'
            WHEN 'N' THEN 'Notificado'
            ELSE b.iestadorec
        END AS [Estatus_Recibo],

        b.msumabruta AS [Suma_asegurada],
        b.msumabrutaext AS [Suma_asegurada_Ext],
        b.mprimabruta AS [Monto_Prima_Bruta],
        b.mprimabrutaext AS [Monto_Prima_Bruta_Ext],
        (b.mgastos + b.motrosgas) AS [Gastos_Notaria],
        (b.mgastosext + b.motrosgasext) AS [Gastos_Notaria_EXT],
        b.mpagado AS [Monto_Recibo],
        b.mpagadoext AS [Monto_Recibo_Ext],
        b.mpagado AS [Monto_Pagado],
        b.mpagadoext AS [Monto_Pagado_Ext],
        b.ptasamon AS [Tasa_Cambio_emision],
        calc.dias_vigencia AS [Dias_de_vigencia],

        CASE
            WHEN prod.cproductor IS NOT NULL THEN CONCAT(prod.cproductor, ' - ', prod.xproductor)
            ELSE 'N/A'
        END AS [Prod_master],

        CASE
            WHEN ag.cagencia IS NOT NULL THEN CONCAT(ag.cagencia, ' - ', ag.xnombre)
            ELSE 'N/A'
        END AS [Agencia],

        COALESCE(gest.xgestor, 'N/A') AS [Gestor],
        COALESCE(CAST(gest.cci_rif AS VARCHAR(20)), 'N/A') AS [Cedula_Gestor],
        COALESCE(sup.xgestor, 'N/A') AS [Supervisor],
        COALESCE(CAST(sup.cci_rif AS VARCHAR(20)), 'N/A') AS [Cedula_Supervisor],
        b.cdoccob AS [Nro_Relacion_de_Ingreso],
        pago.referencia AS [Referencia],
        pago.banco_destino AS [Banco_Destino],
        COALESCE(NULLIF(TRIM(b.cnpoliza_rel), ''), 'N/A') AS [Poliza_Origen],
        b.pcomision AS [Pcomision],
        b.mcomision AS [Comisión_BS],
        b.mcomisionext AS [Comisión_Ext],
        CONVERT(VARCHAR(10), b.fcobro, 103) AS [Fecha_Cobro],

        CASE
            WHEN b.cramo = 18 THEN 'Auto'
            WHEN b.cramo = 7 THEN 'Salud'
            WHEN b.cramo = 30 THEN 'Fianza'
            WHEN b.cramo IN (10,13,16,19,20,23,25,27,28,29,31,37,38,39,41,42) THEN 'Patrimoniales'
            WHEN b.cramo IN (1,4,5,6,8,9,43) THEN 'Personas'
            ELSE NULL
        END AS [Tipo_Ramo],

        b.xobserva AS [Observación],
        TRIM(benef.cid) AS [Cedula_Beneficiario],
        TRIM(benef.xcliente) AS [Nombre_beneficiario],
        TRIM(acre.cid) AS [Cedula_Acreedor],
        TRIM(acre.xcliente) AS [Nombre_Acreedor],
        b.mpret AS [Monto_retenido],
        b.mpretext AS [Monto_retenido_ext],
        b.mpfp AS [Monto_facultativo],
        b.mpfpext AS [Monto_facultativo_ext],
        b.mpcedida AS [Monto_cedido],
        b.mpcedidaext AS [Monto_cedido_ext],

        CASE b.ctipocanal
            WHEN 'A' THEN 'Alterno'
            WHEN 'T' THEN 'Tradicional'
            ELSE b.ctipocanal
        END AS [tipo_canal],

        COALESCE(canal.xcanalalt, 'N/A') AS [canal],
        COALESCE(cob.tipo_de_cobertura, 'N/A') AS [tipo_de_cobertura],

        CAST(
            CASE
                WHEN calc.dias_transcurridos <= 0 OR NULLIF(calc.dias_vigencia, 0) IS NULL THEN 0
                WHEN calc.dias_transcurridos >= calc.dias_vigencia
                    THEN (b.mpagado - b.mcomision)
                ELSE
                    (b.mpagado - b.mcomision)
                    * CAST(calc.dias_transcurridos AS DECIMAL(18,6))
                    / NULLIF(calc.dias_vigencia, 0)
            END
            AS NUMERIC(17,2)
        ) AS [prima_devengada],

        CAST(
            CASE
                WHEN calc.dias_transcurridos <= 0 OR NULLIF(calc.dias_vigencia, 0) IS NULL THEN 0
                WHEN calc.dias_transcurridos >= calc.dias_vigencia
                    THEN (b.mpagadoext - b.mcomisionext)
                ELSE
                    (b.mpagadoext - b.mcomisionext)
                    * CAST(calc.dias_transcurridos AS DECIMAL(18,6))
                    / NULLIF(calc.dias_vigencia, 0)
            END
            AS NUMERIC(17,2)
        ) AS [prima_devengada_ext],

        CASE b.itiporec
            WHEN 'D' THEN 'Devolución'
            WHEN 'A' THEN 'Adicional'
            WHEN 'R' THEN 'Renovación'
            WHEN 'P' THEN 'Primer Año'
            ELSE b.itiporec
        END AS [tipo_movimiento],

        b.ptasamon_pago AS [Tasa_cambio_pago]
    FROM #Base AS b
    CROSS APPLY
    (
        SELECT
            dias_vigencia = DATEDIFF(DAY, b.fdesde, b.fhasta),
            dias_transcurridos = DATEDIFF(DAY, b.fdesde, GETDATE())
    ) AS calc
    LEFT JOIN Sis2000..maramos AS ramo WITH (NOLOCK)
        ON ramo.cramo = b.cramo
    LEFT JOIN Sis2000..maplanes AS plan_auto WITH (NOLOCK)
        ON b.cramo = 18
       AND plan_auto.cramo = b.cramo
       AND plan_auto.cplan = b.cplan
    LEFT JOIN Sis2000..maplanes_per AS plan_per WITH (NOLOCK)
        ON b.cramo <> 18
       AND plan_per.cramo = b.cramo
       AND plan_per.cplan = b.cplan
    LEFT JOIN Sis2000..mamonedas AS mon WITH (NOLOCK)
        ON mon.cmoneda = b.cmoneda_pol
    LEFT JOIN Sis2000..maclient AS tom WITH (NOLOCK)
        ON tom.cci_rif = b.ctenedor
    LEFT JOIN Sis2000..maclient AS aseg WITH (NOLOCK)
        ON aseg.cci_rif = b.casegurado
    LEFT JOIN Sis2000..maclient AS benef WITH (NOLOCK)
        ON benef.cci_rif = b.cbeneficiario
    LEFT JOIN Sis2000..maclient AS acre WITH (NOLOCK)
        ON acre.cci_rif = b.cacreedor
    LEFT JOIN Sis2000..macanalalt AS canal WITH (NOLOCK)
        ON canal.ccanalalt = TRY_CAST(b.ccanalalt AS INT)
    LEFT JOIN Cobertura AS cob
        ON cob.crecibo = b.crecibo
    LEFT JOIN PagoInfo AS pago
        ON pago.ctransaccion = b.cdoccob
    LEFT JOIN Sis2000..magestor AS gest WITH (NOLOCK)
        ON gest.cgestor = b.cgestor
    LEFT JOIN Sis2000..magestor AS sup WITH (NOLOCK)
        ON sup.cgestor = CASE
            WHEN CHARINDEX('-', TRIM(b.cgestor)) > 0
            THEN LEFT(TRIM(b.cgestor), LEN(TRIM(b.cgestor)) - CHARINDEX('-', REVERSE(TRIM(b.cgestor))))
            ELSE TRIM(b.cgestor)
        END
    OUTER APPLY
    (
        SELECT
            productor_codigo =
                CASE
                    WHEN CHARINDEX('-', b.cgestor) > 0
                        THEN LEFT(b.cgestor, CHARINDEX('-', b.cgestor) - 1)
                END,
            agencia_codigo =
                CASE
                    WHEN CHARINDEX('-', b.cgestor) > 0
                     AND CHARINDEX('-', b.cgestor, CHARINDEX('-', b.cgestor) + 1) > 0
                        THEN SUBSTRING(
                                b.cgestor,
                                CHARINDEX('-', b.cgestor) + 1,
                                CHARINDEX('-', b.cgestor, CHARINDEX('-', b.cgestor) + 1) - CHARINDEX('-', b.cgestor) - 1
                             )
                END
    ) AS gi
    LEFT JOIN Sis2000..maproduc AS prod WITH (NOLOCK)
        ON prod.cproductor = TRY_CAST(gi.productor_codigo AS NUMERIC(11,0))
    LEFT JOIN Sis2000..maagencias_web AS ag WITH (NOLOCK)
        ON ag.cagencia = TRY_CAST(gi.agencia_codigo AS INT)
    ORDER BY b.cnrecibo ASC
    OPTION (RECOMPILE);

    DROP TABLE #Base;
END;
GO