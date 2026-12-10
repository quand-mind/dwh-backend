import sql from 'mssql';
import { getSysDbName } from '../config/sysDb.js';

const sqlConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PWD,
  database: process.env.DB_NAME,
  connectionTimeout: 150000,
  requestTimeout: 150000,
  server: process.env.DB_server,
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 150000
  },
  options: {
    encrypt: true,
    trustServerCertificate: true
  }
};

const getPool = async () => {
  return sql.connect(sqlConfig);
};

// ===================== ADMINISTRADOS CRUD =====================

const getAllAdministrados = async (search = '') => {
  const pool = await getPool();
  const request = pool.request();
  let whereClause = '';

  if (search && search.trim()) {
    request.input('search', sql.NVarChar(255), `%${search.trim()}%`);
    whereClause = `
      WHERE xnombre LIKE @search
         OR cci_rif LIKE @search
         OR xcorreo LIKE @search
         OR xtelefono LIKE @search
    `;
  }

  const result = await request.query(`
    SELECT id, xnombre, cci_rif, xcorreo, xtelefono
    FROM dbo.administrados
    ${whereClause}
    ORDER BY xnombre ASC
  `);

  return result.recordset;
};

const createAdministrado = async ({ xnombre, cci_rif, xcorreo, xtelefono }) => {
  const pool = await getPool();
  const result = await pool.request()
    .input('xnombre', sql.NVarChar(255), xnombre.trim())
    .input('cci_rif', sql.VarChar(50), cci_rif.trim())
    .input('xcorreo', sql.NVarChar(255), xcorreo ? xcorreo.trim() : null)
    .input('xtelefono', sql.VarChar(50), xtelefono ? xtelefono.trim() : null)
    .query(`
      INSERT INTO dbo.administrados (xnombre, cci_rif, xcorreo, xtelefono)
      OUTPUT INSERTED.id, INSERTED.xnombre, INSERTED.cci_rif, INSERTED.xcorreo, INSERTED.xtelefono
      VALUES (@xnombre, @cci_rif, @xcorreo, @xtelefono)
    `);

  return result.recordset[0];
};

const updateAdministrado = async (id, { xnombre, cci_rif, xcorreo, xtelefono }) => {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, Number(id))
    .input('xnombre', sql.NVarChar(255), xnombre.trim())
    .input('cci_rif', sql.VarChar(50), cci_rif.trim())
    .input('xcorreo', sql.NVarChar(255), xcorreo ? xcorreo.trim() : null)
    .input('xtelefono', sql.VarChar(50), xtelefono ? xtelefono.trim() : null)
    .query(`
      UPDATE dbo.administrados
      SET xnombre = @xnombre,
          cci_rif = @cci_rif,
          xcorreo = @xcorreo,
          xtelefono = @xtelefono
      OUTPUT INSERTED.id, INSERTED.xnombre, INSERTED.cci_rif, INSERTED.xcorreo, INSERTED.xtelefono
      WHERE id = @id
    `);

  return result.recordset[0] || null;
};

const deleteAdministrado = async (id) => {
  const pool = await getPool();
  const numId = Number(id);

  const usageResult = await pool.request()
    .input('id', sql.Int, numId)
    .query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.sys2000_polizas_administrados WHERE id_administrado = @id) AS polizasCount,
        (SELECT COUNT(*) FROM dbo.sys2000_recibos_administrados WHERE id_administrado = @id) AS recibosCount
    `);

  const { polizasCount, recibosCount } = usageResult.recordset[0];
  if (polizasCount > 0 || recibosCount > 0) {
    return {
      inUse: true,
      polizasCount,
      recibosCount
    };
  }

  const deleteResult = await pool.request()
    .input('id', sql.Int, numId)
    .query(`DELETE FROM dbo.administrados WHERE id = @id`);

  return {
    deleted: deleteResult.rowsAffected[0] > 0
  };
};

// ===================== POLICIES & RECEIPTS =====================

const getPolizasAdministrador = async (filters = {}) => {
  const pool = await getPool();
  const sysDb = getSysDbName();

  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(filters.pageSize, 10) || 15));
  const offset = (page - 1) * pageSize;

  const whereConditions = [
    // Exclude policies with ccanalalt NOT NULL and macanalalt.ctipocanal IN ('T', 'D')
    `NOT (
      a.ccanalalt IS NOT NULL
      AND LTRIM(RTRIM(a.ccanalalt)) <> ''
      AND mc.ctipocanal IN ('T', 'D')
    )`
  ];

  const bindInputs = (request) => {
    if (filters.cproductor !== undefined && filters.cproductor !== null && String(filters.cproductor).trim() !== '') {
      request.input('cproductor', sql.Numeric(18, 0), Number(filters.cproductor));
    }
    if (filters.cramo !== undefined && filters.cramo !== null && String(filters.cramo).trim() !== '') {
      request.input('cramo', sql.SmallInt, Number(filters.cramo));
    }
    if (filters.fdesdeStart && String(filters.fdesdeStart).trim() !== '') {
      request.input('fdesdeStart', sql.Date, filters.fdesdeStart);
    }
    if (filters.fdesdeEnd && String(filters.fdesdeEnd).trim() !== '') {
      request.input('fdesdeEnd', sql.Date, filters.fdesdeEnd);
    }
    if (filters.id_administrado !== undefined && filters.id_administrado !== null && String(filters.id_administrado).trim() !== '' && filters.id_administrado !== 'none') {
      request.input('id_administrado', sql.Int, Number(filters.id_administrado));
    }
    if (filters.cgercom !== undefined && filters.cgercom !== null && String(filters.cgercom).trim() !== '' && filters.cgercom !== 'none') {
      request.input('cgercom', sql.Numeric(18, 0), Number(filters.cgercom));
    }
    if (filters.cejecta !== undefined && filters.cejecta !== null && String(filters.cejecta).trim() !== '' && filters.cejecta !== 'none') {
      request.input('cejecta', sql.Numeric(18, 0), Number(filters.cejecta));
    }
    if (filters.search && String(filters.search).trim() !== '') {
      request.input('search', sql.NVarChar(150), `%${String(filters.search).trim()}%`);
    }
  };

  if (filters.cproductor !== undefined && filters.cproductor !== null && String(filters.cproductor).trim() !== '') {
    whereConditions.push('a.cproductor = @cproductor');
  }
  if (filters.cramo !== undefined && filters.cramo !== null && String(filters.cramo).trim() !== '') {
    whereConditions.push('a.cramo = @cramo');
  }
  if (filters.fdesdeStart && String(filters.fdesdeStart).trim() !== '') {
    whereConditions.push('CONVERT(date, a.fdesde) >= @fdesdeStart');
  }
  if (filters.fdesdeEnd && String(filters.fdesdeEnd).trim() !== '') {
    whereConditions.push('CONVERT(date, a.fdesde) <= @fdesdeEnd');
  }
  if (filters.id_administrado === 'none') {
    whereConditions.push('pa.id_administrado IS NULL');
  } else if (filters.id_administrado !== undefined && filters.id_administrado !== null && String(filters.id_administrado).trim() !== '') {
    whereConditions.push('pa.id_administrado = @id_administrado');
  }
  if (filters.cgercom === 'none') {
    whereConditions.push('(a.cgercom IS NULL OR a.cgercom = 0)');
  } else if (filters.cgercom !== undefined && filters.cgercom !== null && String(filters.cgercom).trim() !== '') {
    whereConditions.push('a.cgercom = @cgercom');
  }
  if (filters.cejecta === 'none') {
    whereConditions.push('(a.cejecta IS NULL OR a.cejecta = 0)');
  } else if (filters.cejecta !== undefined && filters.cejecta !== null && String(filters.cejecta).trim() !== '') {
    whereConditions.push('a.cejecta = @cejecta');
  }
  if (filters.search && String(filters.search).trim() !== '') {
    whereConditions.push(`(
      a.cnpoliza LIKE @search
      OR r.xdescripcion_l LIKE @search
      OR adm.xnombre LIKE @search
      OR gc.xcliente LIKE @search
      OR ej.xcliente LIKE @search
    )`);
  }

  const fromAndJoins = `
    FROM ${sysDb}..adpoliza a
    LEFT JOIN ${sysDb}..macanalalt mc
      ON TRY_CAST(LTRIM(RTRIM(a.ccanalalt)) AS SMALLINT) = mc.ccanalalt
    LEFT JOIN ${sysDb}..maramos r
      ON a.cramo = r.cramo
    LEFT JOIN ${sysDb}..maproduc p
      ON a.cproductor = p.cproductor
    LEFT JOIN ${sysDb}..maclient gc
      ON gc.cci_rif = a.cgercom AND a.cgercom IS NOT NULL AND a.cgercom <> 0
    LEFT JOIN ${sysDb}..maclient ej
      ON ej.cci_rif = a.cejecta AND a.cejecta IS NOT NULL AND a.cejecta <> 0
    LEFT JOIN dbo.sys2000_polizas_administrados pa
      ON pa.cnpoliza = a.cnpoliza
     AND pa.fanopol = a.fanopol
     AND pa.fmespol = a.fmespol
    LEFT JOIN dbo.administrados adm
      ON adm.id = pa.id_administrado
  `;

  const whereSql = `WHERE ${whereConditions.join(' AND ')}`;

  const dataReq = pool.request();
  bindInputs(dataReq);
  dataReq.input('offset', sql.Int, offset);
  dataReq.input('pageSize', sql.Int, pageSize);

  const countReq = pool.request();
  bindInputs(countReq);

  const dataQuery = `
    SELECT
      LTRIM(RTRIM(a.cnpoliza)) AS cnpoliza,
      a.fanopol,
      a.fmespol,
      a.cramo,
      LTRIM(RTRIM(r.xdescripcion_l)) AS xramo,
      a.cproductor,
      COALESCE(NULLIF(LTRIM(RTRIM(p.xproductor)), ''), CAST(a.cproductor AS VARCHAR(30))) AS xproductor,
      a.fdesde,
      a.fhasta,
      a.cgercom,
      CASE
        WHEN NULLIF(LTRIM(RTRIM(gc.xcliente)), '') IS NOT NULL THEN LTRIM(RTRIM(gc.xcliente))
        WHEN a.cgercom IS NOT NULL AND a.cgercom <> 0 THEN CAST(a.cgercom AS VARCHAR(30))
        ELSE ''
      END AS xgercom,
      a.cejecta,
      CASE
        WHEN NULLIF(LTRIM(RTRIM(ej.xcliente)), '') IS NOT NULL THEN LTRIM(RTRIM(ej.xcliente))
        WHEN a.cejecta IS NOT NULL AND a.cejecta <> 0 THEN CAST(a.cejecta AS VARCHAR(30))
        ELSE ''
      END AS xejecta,
      pa.id AS id_poliza_administrado,
      pa.id_administrado,
      adm.xnombre AS xadministrado,
      adm.cci_rif AS cci_rif_administrado
    ${fromAndJoins}
    ${whereSql}
    ORDER BY a.fdesde DESC, a.cnpoliza ASC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
  `;

  const countQuery = `
    SELECT COUNT(*) AS total
    ${fromAndJoins}
    ${whereSql}
  `;

  const [dataResult, countResult] = await Promise.all([
    dataReq.query(dataQuery),
    countReq.query(countQuery)
  ]);

  const total = countResult.recordset[0]?.total || 0;
  return {
    data: dataResult.recordset,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize))
  };
};

const getRecibosByPoliza = async (cnpoliza, fanopol, fmespol) => {
  const pool = await getPool();
  const sysDb = getSysDbName();

  const result = await pool.request()
    .input('cnpoliza', sql.VarChar(30), String(cnpoliza).trim())
    .input('fanopol', sql.SmallInt, Number(fanopol))
    .input('fmespol', sql.TinyInt, Number(fmespol))
    .query(`
      SELECT
        LTRIM(RTRIM(rec.cnrecibo)) AS cnrecibo,
        LTRIM(RTRIM(rec.cnpoliza)) AS cnpoliza,
        rec.fanopol,
        rec.fmespol,
        rec.fdesde,
        rec.fhasta,
        rec.fcobro,
        LTRIM(RTRIM(rec.iestadorec)) AS iestadorec,
        rec.mprimabruta,
        rec.mprimabrutaext,
        rec.mpagado,
        rec.mpagadoext,
        rec.cgercom,
        CASE
          WHEN NULLIF(LTRIM(RTRIM(gc.xcliente)), '') IS NOT NULL THEN LTRIM(RTRIM(gc.xcliente))
          WHEN rec.cgercom IS NOT NULL AND rec.cgercom <> 0 THEN CAST(rec.cgercom AS VARCHAR(30))
          ELSE ''
        END AS xgercom,
        rec.cejecta,
        CASE
          WHEN NULLIF(LTRIM(RTRIM(ej.xcliente)), '') IS NOT NULL THEN LTRIM(RTRIM(ej.xcliente))
          WHEN rec.cejecta IS NOT NULL AND rec.cejecta <> 0 THEN CAST(rec.cejecta AS VARCHAR(30))
          ELSE ''
        END AS xejecta,
        ra.id_administrado,
        adm.xnombre AS xadministrado,
        CASE
          WHEN ISNULL(LTRIM(RTRIM(rec.iestadorec)), '') <> 'C'
           AND rec.fcobro IS NULL
           AND ISNULL(rec.mpagado, 0) = 0
          THEN CAST(1 AS BIT)
          ELSE CAST(0 AS BIT)
        END AS editable
      FROM ${sysDb}..adrecibos rec
      LEFT JOIN ${sysDb}..maclient gc
        ON gc.cci_rif = rec.cgercom AND rec.cgercom IS NOT NULL AND rec.cgercom <> 0
      LEFT JOIN ${sysDb}..maclient ej
        ON ej.cci_rif = rec.cejecta AND rec.cejecta IS NOT NULL AND rec.cejecta <> 0
      LEFT JOIN dbo.sys2000_recibos_administrados ra
        ON ra.cnrecibo = rec.cnrecibo
      LEFT JOIN dbo.administrados adm
        ON adm.id = ra.id_administrado
      WHERE rec.cnpoliza = @cnpoliza
        AND rec.fanopol = @fanopol
        AND rec.fmespol = @fmespol
      ORDER BY rec.fdesde ASC, rec.cnrecibo ASC
    `);

  return result.recordset;
};

const assignAdministradoToPoliza = async ({ cnpoliza, fanopol, fmespol, id_administrado }) => {
  const pool = await getPool();
  const sysDb = getSysDbName();
  const trimmedPoliza = String(cnpoliza).trim();
  const ano = Number(fanopol);
  const mes = Number(fmespol);
  const adminId = (id_administrado === null || id_administrado === undefined || id_administrado === '')
    ? null
    : Number(id_administrado);

  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    if (adminId !== null) {
      // Verify administrado exists
      const checkAdmin = await new sql.Request(transaction)
        .input('id_administrado', sql.Int, adminId)
        .query('SELECT id, xnombre FROM dbo.administrados WHERE id = @id_administrado');

      if (checkAdmin.recordset.length === 0) {
        await transaction.rollback();
        return { error: 'El administrado seleccionado no existe', code: 404 };
      }

      // Upsert policy assignment
      await new sql.Request(transaction)
        .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
        .input('fanopol', sql.SmallInt, ano)
        .input('fmespol', sql.TinyInt, mes)
        .input('id_administrado', sql.Int, adminId)
        .query(`
          MERGE dbo.sys2000_polizas_administrados AS target
          USING (SELECT @cnpoliza AS cnpoliza, @fanopol AS fanopol, @fmespol AS fmespol) AS source
            ON target.cnpoliza = source.cnpoliza
           AND target.fanopol = source.fanopol
           AND target.fmespol = source.fmespol
          WHEN MATCHED THEN
            UPDATE SET id_administrado = @id_administrado
          WHEN NOT MATCHED THEN
            INSERT (cnpoliza, fanopol, fmespol, id_administrado)
            VALUES (@cnpoliza, @fanopol, @fmespol, @id_administrado);
        `);

      // Count total receipts and upsert only eligible receipts
      // Allowed: iestadorec <> 'C' AND fcobro IS NULL AND ISNULL(mpagado, 0) = 0
      const receiptsStats = await new sql.Request(transaction)
        .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
        .input('fanopol', sql.SmallInt, ano)
        .input('fmespol', sql.TinyInt, mes)
        .query(`
          SELECT
            COUNT(*) AS totalReceipts,
            SUM(CASE
              WHEN ISNULL(LTRIM(RTRIM(iestadorec)), '') <> 'C'
               AND fcobro IS NULL
               AND ISNULL(mpagado, 0) = 0
              THEN 1 ELSE 0
            END) AS allowedReceipts
          FROM ${sysDb}..adrecibos
          WHERE cnpoliza = @cnpoliza
            AND fanopol = @fanopol
            AND fmespol = @fmespol
        `);

      await new sql.Request(transaction)
        .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
        .input('fanopol', sql.SmallInt, ano)
        .input('fmespol', sql.TinyInt, mes)
        .input('id_administrado', sql.Int, adminId)
        .query(`
          MERGE dbo.sys2000_recibos_administrados AS target
          USING (
            SELECT LTRIM(RTRIM(cnrecibo)) AS cnrecibo
            FROM ${sysDb}..adrecibos
            WHERE cnpoliza = @cnpoliza
              AND fanopol = @fanopol
              AND fmespol = @fmespol
              AND ISNULL(LTRIM(RTRIM(iestadorec)), '') <> 'C'
              AND fcobro IS NULL
              AND ISNULL(mpagado, 0) = 0
          ) AS source
            ON target.cnrecibo = source.cnrecibo
          WHEN MATCHED THEN
            UPDATE SET id_administrado = @id_administrado
          WHEN NOT MATCHED THEN
            INSERT (cnrecibo, id_administrado)
            VALUES (source.cnrecibo, @id_administrado);
        `);

      await transaction.commit();

      const totalReceipts = receiptsStats.recordset[0]?.totalReceipts || 0;
      const receiptsUpdated = receiptsStats.recordset[0]?.allowedReceipts || 0;

      return {
        success: true,
        cnpoliza: trimmedPoliza,
        fanopol: ano,
        fmespol: mes,
        id_administrado: adminId,
        xadministrado: checkAdmin.recordset[0].xnombre,
        totalReceipts,
        receiptsUpdated,
        skippedReceipts: totalReceipts - receiptsUpdated
      };
    } else {
      // Unassign policy and its eligible receipts
      await new sql.Request(transaction)
        .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
        .input('fanopol', sql.SmallInt, ano)
        .input('fmespol', sql.TinyInt, mes)
        .query(`
          DELETE FROM dbo.sys2000_polizas_administrados
          WHERE cnpoliza = @cnpoliza
            AND fanopol = @fanopol
            AND fmespol = @fmespol
        `);

      const delReceipts = await new sql.Request(transaction)
        .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
        .input('fanopol', sql.SmallInt, ano)
        .input('fmespol', sql.TinyInt, mes)
        .query(`
          DELETE ra
          FROM dbo.sys2000_recibos_administrados ra
          INNER JOIN ${sysDb}..adrecibos rec
            ON ra.cnrecibo = rec.cnrecibo
          WHERE rec.cnpoliza = @cnpoliza
            AND rec.fanopol = @fanopol
            AND rec.fmespol = @fmespol
            AND ISNULL(LTRIM(RTRIM(rec.iestadorec)), '') <> 'C'
            AND rec.fcobro IS NULL
            AND ISNULL(rec.mpagado, 0) = 0
        `);

      await transaction.commit();

      return {
        success: true,
        cnpoliza: trimmedPoliza,
        fanopol: ano,
        fmespol: mes,
        id_administrado: null,
        xadministrado: null,
        receiptsUpdated: delReceipts.rowsAffected[0] || 0
      };
    }
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
};

const assignAdministradoToRecibo = async ({ cnrecibo, id_administrado }) => {
  const pool = await getPool();
  const sysDb = getSysDbName();
  const trimmedRecibo = String(cnrecibo).trim();
  const adminId = (id_administrado === null || id_administrado === undefined || id_administrado === '')
    ? null
    : Number(id_administrado);

  // Verify receipt exists and is eligible
  const receiptCheck = await pool.request()
    .input('cnrecibo', sql.VarChar(30), trimmedRecibo)
    .query(`
      SELECT TOP 1
        LTRIM(RTRIM(cnrecibo)) AS cnrecibo,
        LTRIM(RTRIM(iestadorec)) AS iestadorec,
        fcobro,
        mpagado
      FROM ${sysDb}..adrecibos
      WHERE cnrecibo = @cnrecibo
    `);

  if (receiptCheck.recordset.length === 0) {
    return { error: 'Recibo no encontrado en sys2000', code: 404 };
  }

  const rec = receiptCheck.recordset[0];
  const isBlocked = (rec.iestadorec === 'C') || (rec.fcobro !== null) || (Number(rec.mpagado || 0) !== 0);
  if (isBlocked) {
    return {
      error: 'No se puede modificar el administrado de un recibo cobrado o con monto/fecha de pago registrada.',
      code: 400
    };
  }

  if (adminId !== null) {
    const checkAdmin = await pool.request()
      .input('id_administrado', sql.Int, adminId)
      .query('SELECT id, xnombre FROM dbo.administrados WHERE id = @id_administrado');

    if (checkAdmin.recordset.length === 0) {
      return { error: 'El administrado seleccionado no existe', code: 404 };
    }

    await pool.request()
      .input('cnrecibo', sql.VarChar(30), trimmedRecibo)
      .input('id_administrado', sql.Int, adminId)
      .query(`
        MERGE dbo.sys2000_recibos_administrados AS target
        USING (SELECT @cnrecibo AS cnrecibo) AS source
          ON target.cnrecibo = source.cnrecibo
        WHEN MATCHED THEN
          UPDATE SET id_administrado = @id_administrado
        WHEN NOT MATCHED THEN
          INSERT (cnrecibo, id_administrado)
          VALUES (@cnrecibo, @id_administrado);
      `);

    return {
      success: true,
      cnrecibo: trimmedRecibo,
      id_administrado: adminId,
      xadministrado: checkAdmin.recordset[0].xnombre
    };
  } else {
    await pool.request()
      .input('cnrecibo', sql.VarChar(30), trimmedRecibo)
      .query('DELETE FROM dbo.sys2000_recibos_administrados WHERE cnrecibo = @cnrecibo');

    return {
      success: true,
      cnrecibo: trimmedRecibo,
      id_administrado: null,
      xadministrado: null
    };
  }
};

const parseNullableNumeric = (val) => {
  if (val === null || val === undefined || String(val).trim() === '' || Number(val) === 0) {
    return null;
  }
  const num = Number(val);
  return Number.isNaN(num) ? null : num;
};

const resolveClienteName = async (runner, sysDb, cciRif) => {
  if (cciRif === null) return '';
  const res = await runner
    .input('cci_rif', sql.Numeric(18, 0), cciRif)
    .query(`SELECT TOP 1 LTRIM(RTRIM(xcliente)) AS xcliente FROM ${sysDb}..maclient WHERE cci_rif = @cci_rif`);
  return res.recordset[0]?.xcliente || String(cciRif);
};

const updateComercialPoliza = async ({ cnpoliza, fanopol, fmespol, cgercom, cejecta }) => {
  const pool = await getPool();
  const sysDb = getSysDbName();
  const trimmedPoliza = String(cnpoliza).trim();
  const ano = Number(fanopol);
  const mes = Number(fmespol);

  const hasGercom = cgercom !== undefined;
  const hasEjecta = cejecta !== undefined;
  if (!hasGercom && !hasEjecta) {
    return { error: 'Debe especificar al menos cgercom o cejecta para actualizar.', code: 400 };
  }

  const parsedGercom = hasGercom ? parseNullableNumeric(cgercom) : undefined;
  const parsedEjecta = hasEjecta ? parseNullableNumeric(cejecta) : undefined;

  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const setParts = [];
    const bindFields = (req) => {
      if (hasGercom) {
        req.input('cgercom', sql.Numeric(18, 0), parsedGercom);
      }
      if (hasEjecta) {
        req.input('cejecta', sql.Numeric(18, 0), parsedEjecta);
      }
    };
    if (hasGercom) setParts.push('cgercom = @cgercom');
    if (hasEjecta) setParts.push('cejecta = @cejecta');
    const setSql = setParts.join(', ');

    const polReq = new sql.Request(transaction)
      .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
      .input('fanopol', sql.SmallInt, ano)
      .input('fmespol', sql.TinyInt, mes);
    bindFields(polReq);

    const polUpdate = await polReq.query(`
      UPDATE ${sysDb}..adpoliza
      SET ${setSql}
      WHERE cnpoliza = @cnpoliza
        AND fanopol = @fanopol
        AND fmespol = @fmespol
    `);

    if ((polUpdate.rowsAffected[0] || 0) === 0) {
      await transaction.rollback();
      return { error: 'Póliza no encontrada en sys2000.', code: 404 };
    }

    const statsRes = await new sql.Request(transaction)
      .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
      .input('fanopol', sql.SmallInt, ano)
      .input('fmespol', sql.TinyInt, mes)
      .query(`
        SELECT
          COUNT(*) AS totalReceipts,
          SUM(CASE
            WHEN ISNULL(LTRIM(RTRIM(iestadorec)), '') <> 'C'
             AND fcobro IS NULL
             AND ISNULL(mpagado, 0) = 0
            THEN 1 ELSE 0
          END) AS allowedReceipts
        FROM ${sysDb}..adrecibos
        WHERE cnpoliza = @cnpoliza
          AND fanopol = @fanopol
          AND fmespol = @fmespol
      `);

    const recReq = new sql.Request(transaction)
      .input('cnpoliza', sql.VarChar(30), trimmedPoliza)
      .input('fanopol', sql.SmallInt, ano)
      .input('fmespol', sql.TinyInt, mes);
    bindFields(recReq);

    await recReq.query(`
      UPDATE ${sysDb}..adrecibos
      SET ${setSql}
      WHERE cnpoliza = @cnpoliza
        AND fanopol = @fanopol
        AND fmespol = @fmespol
        AND ISNULL(LTRIM(RTRIM(iestadorec)), '') <> 'C'
        AND fcobro IS NULL
        AND ISNULL(mpagado, 0) = 0
    `);

    const xgercom = hasGercom ? await resolveClienteName(new sql.Request(transaction), sysDb, parsedGercom) : undefined;
    const xejecta = hasEjecta ? await resolveClienteName(new sql.Request(transaction), sysDb, parsedEjecta) : undefined;

    await transaction.commit();

    const totalReceipts = statsRes.recordset[0]?.totalReceipts || 0;
    const receiptsUpdated = statsRes.recordset[0]?.allowedReceipts || 0;

    return {
      success: true,
      cnpoliza: trimmedPoliza,
      fanopol: ano,
      fmespol: mes,
      ...(hasGercom ? { cgercom: parsedGercom, xgercom } : {}),
      ...(hasEjecta ? { cejecta: parsedEjecta, xejecta } : {}),
      totalReceipts,
      receiptsUpdated,
      skippedReceipts: totalReceipts - receiptsUpdated
    };
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
};

const updateComercialRecibo = async ({ cnrecibo, cgercom, cejecta }) => {
  const pool = await getPool();
  const sysDb = getSysDbName();
  const trimmedRecibo = String(cnrecibo).trim();

  const hasGercom = cgercom !== undefined;
  const hasEjecta = cejecta !== undefined;
  if (!hasGercom && !hasEjecta) {
    return { error: 'Debe especificar al menos cgercom o cejecta para actualizar.', code: 400 };
  }

  const receiptCheck = await pool.request()
    .input('cnrecibo', sql.VarChar(30), trimmedRecibo)
    .query(`
      SELECT TOP 1
        LTRIM(RTRIM(cnrecibo)) AS cnrecibo,
        LTRIM(RTRIM(iestadorec)) AS iestadorec,
        fcobro,
        mpagado
      FROM ${sysDb}..adrecibos
      WHERE cnrecibo = @cnrecibo
    `);

  if (receiptCheck.recordset.length === 0) {
    return { error: 'Recibo no encontrado en sys2000.', code: 404 };
  }

  const rec = receiptCheck.recordset[0];
  const isBlocked = (rec.iestadorec === 'C') || (rec.fcobro !== null) || (Number(rec.mpagado || 0) !== 0);
  if (isBlocked) {
    return {
      error: 'No se puede modificar un recibo cobrado o con fecha/monto de pago registrado.',
      code: 400
    };
  }

  const parsedGercom = hasGercom ? parseNullableNumeric(cgercom) : undefined;
  const parsedEjecta = hasEjecta ? parseNullableNumeric(cejecta) : undefined;

  const setParts = [];
  const req = pool.request().input('cnrecibo', sql.VarChar(30), trimmedRecibo);
  if (hasGercom) {
    setParts.push('cgercom = @cgercom');
    req.input('cgercom', sql.Numeric(18, 0), parsedGercom);
  }
  if (hasEjecta) {
    setParts.push('cejecta = @cejecta');
    req.input('cejecta', sql.Numeric(18, 0), parsedEjecta);
  }

  await req.query(`
    UPDATE ${sysDb}..adrecibos
    SET ${setParts.join(', ')}
    WHERE cnrecibo = @cnrecibo
      AND ISNULL(LTRIM(RTRIM(iestadorec)), '') <> 'C'
      AND fcobro IS NULL
      AND ISNULL(mpagado, 0) = 0
  `);

  const xgercom = hasGercom ? await resolveClienteName(pool.request(), sysDb, parsedGercom) : undefined;
  const xejecta = hasEjecta ? await resolveClienteName(pool.request(), sysDb, parsedEjecta) : undefined;

  return {
    success: true,
    cnrecibo: trimmedRecibo,
    ...(hasGercom ? { cgercom: parsedGercom, xgercom } : {}),
    ...(hasEjecta ? { cejecta: parsedEjecta, xejecta } : {})
  };
};

export default {
  getAllAdministrados,
  createAdministrado,
  updateAdministrado,
  deleteAdministrado,
  getPolizasAdministrador,
  getRecibosByPoliza,
  assignAdministradoToPoliza,
  assignAdministradoToRecibo,
  updateComercialPoliza,
  updateComercialRecibo
};
