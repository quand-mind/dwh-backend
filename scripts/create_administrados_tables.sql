-- Migration script: Create tables for Portal Administrador (Administrados, Policies & Receipts)
-- Target database: Dwh_Test (and Dwh_Prod when promoted)

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[administrados]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[administrados] (
        [id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [xnombre] NVARCHAR(255) NOT NULL,
        [cci_rif] VARCHAR(50) NOT NULL,
        [xcorreo] NVARCHAR(255) NULL,
        [xtelefono] VARCHAR(50) NULL
    );

    CREATE INDEX [IX_administrados_cci_rif] ON [dbo].[administrados] ([cci_rif]);
END
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[sys2000_polizas_administrados]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[sys2000_polizas_administrados] (
        [id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [cnpoliza] VARCHAR(30) NOT NULL,
        [fanopol] SMALLINT NOT NULL,
        [fmespol] TINYINT NOT NULL,
        [id_administrado] INT NOT NULL,
        CONSTRAINT [FK_sys2000_polizas_administrados_administrados]
            FOREIGN KEY ([id_administrado]) REFERENCES [dbo].[administrados]([id]),
        CONSTRAINT [UQ_sys2000_polizas_administrados_poliza]
            UNIQUE ([cnpoliza], [fanopol], [fmespol])
    );

    CREATE INDEX [IX_sys2000_polizas_administrados_admin]
        ON [dbo].[sys2000_polizas_administrados] ([id_administrado]);
END
GO

IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[sys2000_recibos_administrados]') AND type in (N'U'))
BEGIN
    CREATE TABLE [dbo].[sys2000_recibos_administrados] (
        [id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [cnrecibo] VARCHAR(30) NOT NULL,
        [id_administrado] INT NOT NULL,
        CONSTRAINT [FK_sys2000_recibos_administrados_administrados]
            FOREIGN KEY ([id_administrado]) REFERENCES [dbo].[administrados]([id]),
        CONSTRAINT [UQ_sys2000_recibos_administrados_recibo]
            UNIQUE ([cnrecibo])
    );

    CREATE INDEX [IX_sys2000_recibos_administrados_admin]
        ON [dbo].[sys2000_recibos_administrados] ([id_administrado]);
END
GO
