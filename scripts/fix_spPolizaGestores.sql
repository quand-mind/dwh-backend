USE [Dwh_Test];
GO

SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

-- =============================================
-- Author:		Hamilton Leon
-- Create date: nose
-- Description:	Reporte de poliza por gestores
-- Fix:         Convertir S.cci_rif (numeric(11,0)) a VARCHAR(20) dentro de COALESCE
--              para evitar error Msg 8114 (varchar to numeric) cuando S.cci_rif es NULL.
-- =============================================
ALTER PROCEDURE [dbo].[spPolizaGestores]
	@finicio DATE,
	@ffin DATE
AS
BEGIN

	SELECT DISTINCT
            trim(A.cnpoliza) 'Poliza',
			case A.itipoprod when 'NU' then 'Nueva' WHEN 'RE' then 'Renovada' ELSE 'N/A' END 'Tipo Poliza',
            trim(ram.xdescripcion_l) 'Ramo',
			(SELECT TOP(1) trim(xplan) from Sis2000_QA..maplanes where cplan = A.cplan) 'Plan',
            (SELECT sum(mprimabruta) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol) 'Prima',
            (SELECT sum(mprimabrutaext) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol) 'Prima extranjera',
            case 
				when A.iestado = 'N' then 'Anulada'
				when (select count(*) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol and iestadorec = 'P') > 0 then 'Pendiente'
				when (select count(*) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol) = (select count(*) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol and iestadorec = 'C') then 'Cobrada'
            end  'Estatus',
            --A.cpoliza, 
            trim(MC.cid) ' Cedula del Asegurado',
            trim(MC.xcliente) 'Nombre del Asegurado',
            trim(A.cmoneda) 'moneda',
            coalesce(FORMAT(A.forigen, 'dd-MM-yyyy'), FORMAT(A.fingreso, 'dd-MM-yyyy')) as 'Fecha Emision',
            (SELECT top(1) ptasamon from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol) 'tasa de emision',
            FORMAT((select MAX(fcobro) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol), 'dd-MM-yyyy') as 'Ultíma Fecha cobro',
            (SELECT TOP(1) ptasamon_pago from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol order by fcobro desc) 'Ultíma tasa de pago',
			(SELECT sum(mpagado) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol) 'Prima cobrada',
            (SELECT sum(mpagadoext) from Sis2000_QA..adrecibos where cpoliza = A.cpoliza and fanopol = A.fanopol and fmespol = A.fmespol) 'Prima cobrada extranjera',
            FORMAT(A.fdesde, 'dd-MM-yyyy') as 'Fecha desde',
            FORMAT(A.fhasta, 'dd-MM-yyyy') as 'Fecha hasta',
            (select xcanalalt from Sis2000_QA..macanalalt where ccanalalt = a.ccanalalt) 'Canal',
    -- Parte 1 productor master
    COALESCE((select concat(cproductor,' - ',xproductor) from Sis2000_QA..maproduc where cproductor = a.cproductor),'N/A') AS 'Productor master',

    -- Parte 2 agencia
    COALESCE((select concat(cagencia,' - ',xnombre) from Sis2000_QA..maagencias_web where cagencia=TRY_CAST(CASE 
        WHEN CHARINDEX('-', A.cgestor) > 0 
             AND CHARINDEX('-', A.cgestor, CHARINDEX('-', A.cgestor) + 1) > 0 
        THEN SUBSTRING(
            A.cgestor,
            CHARINDEX('-', A.cgestor) + 1,
            CHARINDEX('-', A.cgestor, CHARINDEX('-', A.cgestor) + 1) 
              - CHARINDEX('-', A.cgestor) - 1
        )
        ELSE NULL
    END AS INT)) ,'N/A') AS 'Agencia',

            COALESCE(S.xgestor,'N/A') as 'Gestor',
			COALESCE(CAST(S.cci_rif AS VARCHAR(20)),'N/A') as 'Cedula Gestor'
        FROM
            Sis2000_QA..adpoliza AS A
        LEFT OUTER JOIN
            Sis2000_QA..maclient AS MC ON MC.cci_rif = A.casegurado
        left JOIN
            Sis2000_QA..magestor AS S ON S.cgestor = A.cgestor
        left join 
            Sis2000_QA..maramos ram on a.cramo = ram.cramo
        /*left join
            Sis2000_QA..adrecibos rec on a.cpoliza = rec.cpoliza and a.fanopol = rec.fanopol and a.fmespol = rec.fmespol*/
        where  --a.ctipocanal = 'A' or a.cproductor = 80080 or a.cgestor <> '80080-0-0' or 
         a.ccanalalt in (select ccanalalt from sis2000_QA..macanalalt where breportes = 1)
         and CONVERT(date,a.forigen) BETWEEN @finicio and @ffin
         and a.casegurado <> 21 
END;
GO
