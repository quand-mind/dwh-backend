import sql from 'mssql'
import { getSysDbName } from '../config/sysDb.js'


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
    encrypt: true, // for azure
    trustServerCertificate: true // change to true for local dev / self-signed certs
  }
}

const getAllRamos = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT * FROM ${getSysDbName()}..maramos`)

    const records = result.recordsets[0]

    return records
  } catch (err) {
    console.log('Error al obtener los ramos', err)
    return err
  }
}

const getGestores = async (citem) => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const sysDb = getSysDbName()
    console.log(`SELECT * FROM ${sysDb}..magestor WHERE cgestor like '${citem}%'`);
    const result = await sql.query(`SELECT * FROM ${sysDb}..magestor WHERE cgestor like '${citem}%'`);

    const records = result.recordset

    return records
  } catch (err) {
    console.log('Error al obtener los ramos', err)
    return err
  }
}
const getOrigenes = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string

    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT * FROM maorigen where bactivo = 1`)
    console.log(result)

    const records = result.recordsets[0]

    return records
  } catch (err) {
    console.log(sqlConfig)
    console.log('Error al obtener los origenes', err)
    return err
  }
}
const getReports = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT * FROM mareportes where bactivo = 1`)

    const records = result.recordsets[0]

    return records
  } catch (err) {
    console.log('Error al obtener los reportes', err)
    return err
  }
}
const getOrigenesApi = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const result = await sql.query(`select distinct(LTRIM(RTRIM(xcanal_venta))) as text, LTRIM(RTRIM(corigen_rel)) as value from ${getSysDbName()}..maclient_api`)

    const records = result.recordsets[0]

    return records
  } catch (err) {
    console.log('Error al obtener los origenes', err)
    return err
  }
}
const getCanalesVenta = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)

    const result = await sql.query(`select distinct(LTRIM(RTRIM(xcanalalt))) as text, LTRIM(RTRIM(ccanalalt)) as value from ${getSysDbName()}..macanalalt where ctipocanal <> 'T' and bgrafico = 1`)

    const records = result.recordsets[0]

    return records
  } catch (err) {
    console.log('Error al obtener los canales', err)
    return err
  }
}
const getSubCanalesVenta = async (ccanal) => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const result = await sql.query(`select TRIM(xdescripcion) as text, cscanalalt as value, ccanalalt as depends from ${getSysDbName()}..mascanalalt where ccanalalt = ${Number(ccanal)}`)

    const records = result.recordsets[0]

    return records
  } catch (err) {
    console.log('Error al obtener los canales', err)
    return err
  }
}

const getProductos = async () => {
  try {
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT trim(cproducto) as value, trim(xdescripcion_l) as text FROM ${getSysDbName()}..maproductos`)
    return result.recordsets[0]
  }
  catch (err) {
    console.log('Error al obtener los productos', err)
    return err
  }
}

const getProductores = async () => {
  try {
    await sql.connect(sqlConfig)
    const result = await sql.query(`
      SELECT
        cproductor AS value,
        CASE
          WHEN NULLIF(LTRIM(RTRIM(xproductor)), '') IS NOT NULL
          THEN CONCAT(CAST(cproductor AS VARCHAR(20)), ' - ', LTRIM(RTRIM(xproductor)))
          ELSE CAST(cproductor AS VARCHAR(20))
        END AS text
      FROM ${getSysDbName()}..maproduc
      ORDER BY text ASC
    `)
    return result.recordsets[0]
  } catch (err) {
    console.log('Error al obtener los productores', err)
    return err
  }
}

const getClientesRelByTipo = async (cclaveTipo) => {
  try {
    const pool = await sql.connect(sqlConfig)
    const sysDb = getSysDbName()
    const result = await pool.request()
      .input('cclaveTipo', sql.VarChar(20), cclaveTipo)
      .query(`
        SELECT DISTINCT
          r.cci_rif AS value,
          CASE
            WHEN NULLIF(LTRIM(RTRIM(c.xcliente)), '') IS NOT NULL
            THEN LTRIM(RTRIM(c.xcliente))
            ELSE CAST(r.cci_rif AS VARCHAR(30))
          END AS text,
          LTRIM(RTRIM(c.cid)) AS cid
        FROM ${sysDb}..MACLIENT_REL r
        LEFT JOIN ${sysDb}..maclient c
          ON c.cci_rif = r.cci_rif
        WHERE LTRIM(RTRIM(r.cclave_tipo)) = @cclaveTipo
        ORDER BY text ASC
      `)
    return result.recordset
  } catch (err) {
    console.log(`Error al obtener ${cclaveTipo}`, err)
    return err
  }
}

const getGerentesComerciales = async () => {
  return getClientesRelByTipo('GERCOMERCIAL')
}

const getEjecutivosCuenta = async () => {
  return getClientesRelByTipo('EJECTCUENTA')
}

export default {
  getAllRamos,
  getGestores,
  getOrigenes,
  getReports,
  getOrigenesApi,
  getCanalesVenta,
  getSubCanalesVenta,
  getProductos,
  getProductores,
  getGerentesComerciales,
  getEjecutivosCuenta
}