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

    ;WITH Base AS
    (
        SELECT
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
        FROM Sis2000_QA..adpoliza p
        INNER JOIN Sis2000_QA..adrecibos r
            ON  r.cpoliza = p.cpoliza
            AND r.fmespol = p.fmespol
            AND r.fanopol = p.fanopol
        WHERE
            (
                @estado IS NULL
                OR (@estado = 'D' AND r.itiporec = 'D')
                OR (@estado <> 'D' AND r.iestadorec = @estado)
            )
            AND
            (
                @fdesdePol IS NULL
                OR
                CASE
                    WHEN @estado = 'C' THEN CONVERT(date, r.fcobro)
                    WHEN @estado = 'A' THEN CONVERT(date, r.fanulacion)
                    ELSE CONVERT(date, r.fdesde)
                END >= @fdesdePol
            )
            AND
            (
                @fhastaPol IS NULL
                OR
                CASE
                    WHEN @estado = 'C' THEN CONVERT(date, r.fcobro)
                    WHEN @estado = 'A' THEN CONVERT(date, r.fanulacion)
                    ELSE CONVERT(date, r.fdesde)
                END <= @fhastaPol
            )
            AND (@poliza IS NULL OR p.cnpoliza = @poliza)
            AND (@productor IS NULL OR r.cproductor = @productor)
            AND (@ramo IS NULL OR p.cramo = @ramo)
            AND
            (
                @cliente IS NULL
                OR r.cacreedor = @cliente
                OR r.casegurado = @cliente
                OR r.cbeneficiario = @cliente
                OR r.ctenedor = @cliente
            )
            AND (@acreedor IS NULL OR r.cacreedor = @acreedor)
            AND (@asegurado IS NULL OR r.casegurado = @asegurado)
            AND (@beneficiario IS NULL OR r.cbeneficiario = @beneficiario)
            AND (@tomador IS NULL OR r.ctenedor = @tomador)
            AND (@moneda IS NULL OR r.cmoneda LIKE '%' + @moneda + '%')
            AND (@canal IS NULL OR r.ccanalalt = @canal)
            AND p.ccanalalt IN (SELECT ccanalalt from Sis2000_QA..macanalalt where breportes = 1)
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
        FROM Sis2000_QA..adpolcob pc
        GROUP BY pc.crecibo
    ),
    PagoInfo AS
    (
        SELECT
            cp.ctransaccion,
            STRING_AGG(TRIM(cp.xreferencia), ' / ') AS referencia,
            STRING_AGG(TRIM(mb.xbanco), ' / ') AS banco_destino
        FROM Sis2000_QA..cbreporte_pago cp
        LEFT JOIN Sis2000_QA..mabanco mb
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
        DATEDIFF(DAY, b.fdesde, b.fhasta) AS [Dias_de_vigencia],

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
                WHEN DATEDIFF(DAY, b.fdesde, GETDATE()) <= 0 THEN 0
                WHEN NULLIF(DATEDIFF(DAY, b.fdesde, b.fhasta), 0) IS NULL THEN 0
                WHEN DATEDIFF(DAY, b.fdesde, GETDATE()) >= DATEDIFF(DAY, b.fdesde, b.fhasta)
                    THEN (b.mpagado - b.mcomision)
                ELSE
                    (b.mpagado - b.mcomision)
                    * CAST(DATEDIFF(DAY, b.fdesde, GETDATE()) AS DECIMAL(18,6))
                    / NULLIF(DATEDIFF(DAY, b.fdesde, b.fhasta), 0)
            END
            AS NUMERIC(17,2)
        ) AS [prima_devengada],

        CAST(
            CASE
                WHEN DATEDIFF(DAY, b.fdesde, GETDATE()) <= 0 THEN 0
                WHEN NULLIF(DATEDIFF(DAY, b.fdesde, b.fhasta), 0) IS NULL THEN 0
                WHEN DATEDIFF(DAY, b.fdesde, GETDATE()) >= DATEDIFF(DAY, b.fdesde, b.fhasta)
                    THEN (b.mpagadoext - b.mcomisionext)
                ELSE
                    (b.mpagadoext - b.mcomisionext)
                    * CAST(DATEDIFF(DAY, b.fdesde, GETDATE()) AS DECIMAL(18,6))
                    / NULLIF(DATEDIFF(DAY, b.fdesde, b.fhasta), 0)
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
    FROM Base b
    LEFT JOIN Sis2000_QA..maramos ramo
        ON ramo.cramo = b.cramo
    LEFT JOIN Sis2000_QA..maplanes plan_auto
        ON b.cramo = 18
       AND plan_auto.cramo = b.cramo
       AND plan_auto.cplan = b.cplan
    LEFT JOIN Sis2000_QA..maplanes_per plan_per
        ON b.cramo <> 18
       AND plan_per.cramo = b.cramo
       AND plan_per.cplan = b.cplan
    LEFT JOIN Sis2000_QA..mamonedas mon
        ON mon.cmoneda = b.cmoneda_pol
    LEFT JOIN Sis2000_QA..maclient tom
        ON tom.cci_rif = b.ctenedor
    LEFT JOIN Sis2000_QA..maclient aseg
        ON aseg.cci_rif = b.casegurado
    LEFT JOIN Sis2000_QA..maclient benef
        ON benef.cci_rif = b.cbeneficiario
    LEFT JOIN Sis2000_QA..maclient acre
        ON acre.cci_rif = b.cacreedor
    LEFT JOIN Sis2000_QA..macanalalt canal
        ON canal.ccanalalt = b.ccanalalt
    LEFT JOIN Cobertura cob
        ON cob.crecibo = b.crecibo
    LEFT JOIN PagoInfo pago
        ON pago.ctransaccion = b.cdoccob
    LEFT JOIN Sis2000_QA..magestor gest
        ON gest.cgestor = b.cgestor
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
    ) gi
    LEFT JOIN Sis2000_QA..maproduc prod
        ON prod.cproductor = TRY_CAST(gi.productor_codigo AS NUMERIC(11,0))
    LEFT JOIN Sis2000_QA..maagencias_web ag
        ON ag.cagencia = TRY_CAST(gi.agencia_codigo AS INT)
    ORDER BY b.cnrecibo ASC
    OPTION (RECOMPILE);
END;
GO
