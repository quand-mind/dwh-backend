-- =====================================================================
-- CORRECCIÓN: dbo.Lista_Clientes
-- Motivo: ROW_NUMBER() OVER (PARTITION BY NULL ORDER BY id) generaba
--         empates entre los 6 orígenes de maVclientes_all (todos tienen
--         los mismos IDs), devolviendo clientes distintos para el mismo
--         número de 'orden' según el plan de ejecución.
-- Solución: Ordenamiento determinístico por (id, corigen, xcedula, xnombre).
--
-- NOTA PARA PRODUCCIÓN: cambiar USE [Dwh_Test] -> USE [Dwh_Prod].
-- =====================================================================

USE [Dwh_Test];
GO

SET ANSI_NULLS ON;
GO
SET QUOTED_IDENTIFIER ON;
GO

ALTER VIEW [dbo].[Lista_Clientes]
AS
SELECT
    ROW_NUMBER() OVER (ORDER BY id, corigen, xcedula, xnombre) AS orden,
    *
FROM dbo.maVclientes_all;
GO
