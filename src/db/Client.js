import sql from 'mssql'
import moment from 'moment';
import { getSysDbName } from '../config/sysDb.js';

let clientsData = []
let allClients = []
let countAllClients = 0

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

function compareByCode(a, b) {
  if (a.id < b.id) {
    return -1;
  }
  if (a.id > b.id) {
    return 1;
  }
  return 0;
}

const setAllClients = async () => {
  try {
    await sql.connect(sqlConfig)
    if (!countAllClients) {
      const result = await sql.query(`SELECT COUNT(orden) AS count from lista_clientes`)
      countAllClients = result.recordsets[0][0].count
    }
    return countAllClients
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }
}
const queryRows = (firstItem, varItem) => {
  return `ORDER BY ${varItem} OFFSET ${parseInt(firstItem)} ROWS FETCH NEXT 10 ROWS ONLY`
}
const getAllClients = async (firstItem) => {
  try {
    const hasPagination = firstItem !== undefined && firstItem !== null
    const offset = hasPagination ? Math.max(0, parseInt(firstItem, 10) || 0) : null
    const pool = await sql.connect(sqlConfig)
    const request = pool.request()

    let query = `SELECT cid, xnombre, corigen, xorigen, fnacimiento, orden, xtelefono1, xcompania, xcedula FROM lista_clientes`
    if (hasPagination) {
      request.input('startOrden', sql.Int, offset)
      request.input('endOrden', sql.Int, offset + 10)
      query = `${query} WHERE orden > @startOrden AND orden <= @endOrden ORDER BY orden`
    }

    const result = await request.query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; ${query}`)
    const records = result.recordset

    if (hasPagination) {
      return { records, query }
    } else {
      return records
    }
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return { error: err?.message || 'Error al obtener los clientes', code: 500 }
  }
}
const getClientData = async (orden) => {
  try {
    const ordenNum = parseInt(orden, 10)
    if (Number.isNaN(ordenNum)) {
      return { error: 'Orden de cliente inválido', code: 400 }
    }
    const pool = await sql.connect(sqlConfig)
    const result = await pool.request()
      .input('orden', sql.BigInt, ordenNum)
      .query(`SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SELECT * FROM lista_clientes WHERE orden = @orden`)

    if (!result.recordset || result.recordset.length === 0) {
      return { error: 'Cliente no encontrado', code: 404 }
    }

    return result.recordset[0]
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return { error: err?.message || 'Error al obtener el cliente', code: 500 }
  }
}

const formatData = (item) => {
  clientsData.push(item)
}
const getDashboardClientData = async () => {

  try {
    // Array de Sistemas
    await sql.connect(sqlConfig)
    const objectItems = [
      { label: 'Sys2000', value: 1, color: '#000000' },
      { label: 'ArysAuto', value: 2, color: '#fdb101' },
      { label: 'ManMar', value: 3, color: '#334ebd' },
      { label: 'Beeinsurance', value: 4, color: '#F1B592' },
      { label: 'Pasarela de Ventas', value: 5, color: '#4A80F4' },
      { label: 'Logistika', value: 6, color: '#FF794B' }
    ]

    let records1 = []
    let records2 = []
    let recordsData1 = []
    let recordsData2 = []
    // Array de Meses
    let months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

    let queryItems1 = ''
    let queryItems2 = ''

    let z = 1
    // Ciclo para obtener la totalidad de valores de cada sistema
    for (const objectItem of objectItems) {
      // Query del 1er gráfico
      queryItems1 += `SUM(CASE When corigen = ${objectItem.value} THEN 1 ELSE 0 END)`
      if (z < objectItems.length) {
        queryItems1 += ','
      }

      let actualDate = new Date()
      const year = actualDate.getFullYear()
      let month = actualDate.getMonth()

      let actualMonth = month + 1
      let actualYear = year - 1
      let x = 0
      let iter = 1
      // Ciclo para generar las fechas de cada mes y obtener los valores por mes
      while (x == 0) {

        let lastDate = moment(new Date(actualYear, actualMonth + 1, 0)).format('MM-DD-YYYY');
        let firstDate = moment(new Date(actualYear, actualMonth, 0)).format('MM-DD-YYYY');
        // Query del 2do gráfico
        queryItems2 += `SUM(CASE When corigen = ${objectItem.value} AND fcreacion >= '${firstDate}' AND fcreacion <= '${lastDate}' Then 1 Else 0 End)`

        actualMonth++
        // Cambio de año luego del mes 12 (11 porque el ciclo empieza en 0)
        if (actualMonth > 11) {
          actualMonth = 0
          actualYear++
        }
        if (actualMonth == month + 1 && x == 0) {
          if (z < objectItems.length) {
            queryItems2 += ','
          }
          x++
        } else {
          queryItems2 += ','
        }
        if (iter == 12) {
          x = 1
          // queryItems1 = queryItems1.slice(0, -1)

        }
        iter++
      }
      z++
    }

    var lastChar = queryItems2.substr(queryItems2.length - 1)
    if (lastChar != ')') {
      queryItems2 = queryItems2.slice(0, -1)
    }
    const query1 = `SELECT ${queryItems1} FROM lista_clientes`
    const query2 = `SELECT ${queryItems2} FROM lista_clientes`


    let result1 = await sql.query(query1)
    records1 = result1.recordset[0]['']
    let result2 = await sql.query(query2)
    records2 = result2.recordset[0]['']

    let y = 0
    z = 0
    for (const objectItem of objectItems) {
      let actualDate = new Date()
      const year = actualDate.getFullYear()
      let month = actualDate.getMonth()
      let monthData = null

      let actualMonth = month + 1
      let actualYear = year - 1
      let x = 0
      let item1 = {}
      let item2 = {}

      item1.color = objectItem.color
      item1.data = records1[y]
      item1.label = objectItem.label

      recordsData1.push(item1)

      item2.color = objectItem.color
      item2.data = []
      item2.label = objectItem.label
      let iter = 1


      while (x == 0) {
        let lastDate = new Date(actualYear, actualMonth + 1, 0);
        let firstDate = new Date(actualYear, actualMonth, 0);

        item2.data.push({ label: months[actualMonth], data: records2[z], date: Intl.DateTimeFormat('en-US').format(firstDate) + '-' + Intl.DateTimeFormat('en-US').format(lastDate) })
        actualMonth++
        if (actualMonth > 11) {
          actualMonth = 0
          actualYear++
        }
        if (actualMonth == month + 1 && x == 0) {
          x++
        }
        z++
        if (iter == 12) {
          x = 1
        }
        iter++
      }
      recordsData2.push(item2)
      y++


    }
    const actualDate = new Date()
    const month = actualDate.getMonth()
    let arr1 = months.slice(0, month + 1);
    let arr2 = months.slice(month + 1, month + months.length);
    months = arr2.concat(arr1)
    return { recordsData1, recordsData2, months }
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }
}
const getCountClientsAndSearch = async (string, body) => {
  let initialQuery = 'SELECT COUNT(orden) AS count from lista_clientes'

  let finalQuery = setQuery(string, body, initialQuery, 'lista_clientes.')

  await sql.connect(sqlConfig)

  const result = await sql.query(finalQuery)
  let count = 0
  if (result.recordset[1]) {
    count = result.recordset[1].count
  } else {
    count = result.recordset[0].count
  }

  return count
}
const getCompanies = async (table) => {
  try {
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT * FROM maorigen`)
    const records = result.recordset

    return records
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }

}
const getReports = async (table) => {
  try {
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT * FROM mareportes where bactivo = 1`)
    const records = result.recordset

    return records
  } catch (err) {
    console.log('Error al Obtener los reportes', err)
    return err
  }

}
const searchWithTable = async (table) => {
  try {
    if (!table || !/^[A-Za-z0-9_]+$/.test(table)) {
      return { error: 'Nombre de tabla inválido', code: 400 }
    }
    await sql.connect(sqlConfig)
    let query = `SELECT * FROM ${table}`
    if (table === 'Clientes_Sis2000') {
      query = `
        SELECT
          id,
          cci_rif,
          LTRIM(RTRIM(cid)) AS cid,
          LTRIM(RTRIM(xnombre)) AS xnombre,
          LTRIM(RTRIM(xapellido)) AS xapellido,
          LTRIM(RTRIM(xcliente)) AS xcliente,
          fnacimiento,
          LTRIM(RTRIM(isexo)) AS isexo,
          LTRIM(RTRIM(iestado_civil)) AS iestado_civil,
          LTRIM(RTRIM(xcorreo)) AS xcorreo,
          LTRIM(RTRIM(xtelefono)) AS xtelefono,
          cpais,
          cestado,
          cciudad,
          LTRIM(RTRIM(xdireccion)) AS xdireccion,
          czona_postal,
          fcreacion
        FROM Clientes_Sis2000
      `
    }
    const result = await sql.query(query)
    const records = result.recordset || []

    return records
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return {
      error: err?.originalError?.info?.message || err?.message || `Error al consultar la tabla ${table}`,
      code: 500
    }
  }
}
const getSystemData = async (table) => {
  try {
    let fields = { id: '', email: '', telefono: '', nacimiento: '' }
    if (table == 'Clientes_Sis2000') {
      fields.id = 'id'; fields.email = 'xcorreo', fields.telefono = 'xtelefono', fields.nacimiento = 'fnacimiento'
    } else if (table == 'clcliente') {
      fields.id = 'ccliente'; fields.email = 'xemail', fields.telefono = 'xtelefono', fields.nacimiento = 'fnacimiento'
    } else if (table == 'Clientes_ManMar') {
      fields.id = 'id'; fields.email = 'xcorreo', fields.telefono = 'xtelefono1', fields.nacimiento = 'fnacimiento'
    } else if (table == 'Clientes_BeeInsurance') {
      fields.id = 'id'; fields.email = 'xcorreo', fields.telefono = 'xtelefono1', fields.nacimiento = 'fnacimiento'
    } else if (table == 'Clientes_Pasarela') {
      fields.id = 'id_buy'; fields.email = 'xcorreo', fields.telefono = 'xtelefono1', fields.nacimiento = 'fnacimiento'
    } else if (table == 'Clientes_RMS') {
      fields.id = 'id'; fields.email = 'xcorreo', fields.telefono = 'xtelefono1', fields.nacimiento = 'fnacimiento'
    }
    let query = `
      SELECT xnombre = 'Sin Correo', COUNT(${fields.id}) as ntotal FROM ${table} WHERE ${fields.email} IS NULL UNION 
      SELECT xnombre = 'Sin Telefono', COUNT(${fields.id}) as ntotal FROM ${table} WHERE ${fields.telefono} IS NULL UNION
      SELECT xnombre = 'Sin Fecha de Nacimiento', COUNT(${fields.id}) as ntotal FROM ${table} WHERE ${fields.nacimiento} IS NULL UNION
      SELECT xnombre = 'Total', COUNT(${fields.id}) as ntotal FROM ${table}
    `
    await sql.connect(sqlConfig)
    const result = await sql.query(query)
    const records = result.recordset

    return records
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }

}
const buildReceiptStatusFilter = (sysDb, tableAlias, iestadoRecibo) => {
  if (!iestadoRecibo) return ''
  const recTable = `${sysDb}..adrecibos`
  const recJoin = `rec.cnpoliza = ${tableAlias}.cnpoliza AND rec.fanopol = ${tableAlias}.fanopol AND rec.fmespol = ${tableAlias}.fmespol`

  if (iestadoRecibo === 'C') {
    return `(EXISTS (SELECT 1 FROM ${recTable} rec WHERE ${recJoin}) AND NOT EXISTS (SELECT 1 FROM ${recTable} rec WHERE ${recJoin} AND (rec.iestadorec <> 'C' OR rec.iestadorec IS NULL)))`
  } else if (iestadoRecibo === 'P') {
    return `(EXISTS (SELECT 1 FROM ${recTable} rec WHERE ${recJoin} AND rec.iestadorec = 'P') AND NOT EXISTS (SELECT 1 FROM ${recTable} rec WHERE ${recJoin} AND rec.iestadorec = 'A'))`
  } else if (iestadoRecibo === 'A') {
    return `${tableAlias}.iestado = 'N'`
  }
  return ''
}

const getProductsByUser = async (cgestor, page, string, body) => {
  try {
    const sysDb = getSysDbName()
    await sql.connect(sqlConfig)

    const resultClient = await sql.query(`SELECT cgestor from ${sysDb}..magestor WHERE cgestor = '${cgestor}'`)

    if (resultClient.recordset.length > 0) {
      if (body.cgestor) {
        body.cgestor = `${body.cgestor}%(LIKE)`
      } else {
        body.cgestor = `${cgestor}%(LIKE)`
      }
      const offsetRows = (page * 10) - 10
      const queryRowsA = queryRows(offsetRows, 'cnpoliza')

      let initialQuery = `SELECT cnpoliza, casegurado, (select trim(xcliente) from ${sysDb}..maclient where cci_rif = adpoliza.casegurado) xasegurado, cgestor, (select xgestor from ${sysDb}..magestor where cgestor = adpoliza.cgestor) xgestor, fdesde, fhasta, (select CONVERT(varchar(20), sum(mprimabrutaext)) from ${sysDb}..adrecibos where cpoliza = adpoliza.cpoliza and fanopol = adpoliza.fanopol and fmespol = adpoliza.fmespol) as mprimaext, (
      CASE WHEN 
        (SELECT COUNT(*) FROM ${sysDb}..adrecibos where cpoliza = adpoliza.cpoliza and fanopol = adpoliza.fanopol and fmespol = adpoliza.fmespol and iestadorec = 'C') = (SELECT COUNT(*) FROM ${sysDb}..adrecibos where cpoliza = adpoliza.cpoliza and fanopol = adpoliza.fanopol and fmespol = adpoliza.fmespol) THEN 'Cobrada'
      WHEN 
        (SELECT COUNT(*) FROM ${sysDb}..adrecibos where cpoliza = adpoliza.cpoliza and fanopol = adpoliza.fanopol and fmespol = adpoliza.fmespol and iestadorec = 'A') = (SELECT COUNT(*) FROM ${sysDb}..adrecibos where cpoliza = adpoliza.cpoliza and fanopol = adpoliza.fanopol and fmespol = adpoliza.fmespol) THEN 'Anulada'
      ELSE 'Pendiente' END) as estado_pag, fanopol, fmespol FROM ${sysDb}..adpoliza`
      let initialQuery2 = `SELECT count(*) as total FROM ${sysDb}..adpoliza`
      const main = body.main
      delete body.main
      const iestadoRecibo = body.iestadorec
        ? String(body.iestadorec).replace(/^['"]|['"]$/g, '').trim().toUpperCase()
        : null
      delete body.iestadorec
      if (main) {
        delete body.cgestor
        if (body.centidad == 'C') {
          body.ccanalalt = body.citem
        } else {
          body.cproductor = body.citem
        }
      }
      delete body.citem
      delete body.centidad
      let finalQuery = setQuery(string, body, initialQuery)
      let finalQuery2 = setQuery(string, body, initialQuery2)

      const receiptFilter = buildReceiptStatusFilter(sysDb, 'adpoliza', iestadoRecibo)
      if (receiptFilter) {
        const connector = (Object.keys(body).length > 0 || string != '------') ? ' AND ' : ' WHERE '
        finalQuery += `${connector}${receiptFilter}`
        finalQuery2 += `${connector}${receiptFilter}`
      }
      // make sure that any items are correctly URL encoded in the connection string    

      const result = await sql.query(`${finalQuery} ${queryRowsA}`)
      const result2 = await sql.query(`${finalQuery2}`)
      const total = result2.recordset[0].total
      const records = result.recordset
      return { data: records, total }

    } else {
      return { error: 'Usuario No encontrado', code: 403 }
    }


  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }
}
const getAllClientsAndSearch = async (page, string, body) => {
  try {

    const offsetRows = (page * 10) - 10
    const queryRowsA = queryRows(offsetRows, 'orden')

    let initialQuery = 'SELECT orden, cid, xnombre, corigen, xorigen, fnacimiento, xtelefono1, xcompania, xcedula FROM lista_clientes'

    let finalQuery = setQuery(string, body, initialQuery, 'lista_clientes.')
    // make sure that any items are correctly URL encoded in the connection string    

    await sql.connect(sqlConfig)
    const result = await sql.query(`${finalQuery} ${queryRowsA}`)
    const records = result.recordsets[0]

    return { records, query: finalQuery }

  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }
}

const setQuery = (string, body, initialQuery, table) => {

  const bodyKeys = Object.keys(body)

  let queryFilters = ''
  let x = 0
  if (bodyKeys.length > 0) {
    for (let key of bodyKeys) {
      if (x > 0) {
        queryFilters += ' AND '
      } else {
        queryFilters += ' WHERE '
      }
      let filterItems = []
      if (key[0].includes('f')) {
        const value_splitted = body[key].split(' - ')
        let date1, date2 = ''
        key = `CONVERT(date, ${table || ''}${key})`
        if (value_splitted.length == 1) {
          date1 = moment(new Date(value_splitted[0])).format('MM-DD-YYYY');
          if (value_splitted[0].includes('>')) {
            queryFilters += `(${key} <= '${date1}')`
          } else {
            queryFilters += `(${key} >= '${date1}')`
          }
        } else {
          date2 = moment(new Date(value_splitted[0])).format('MM-DD-YYYY');
          date1 = moment(new Date(value_splitted[1])).format('MM-DD-YYYY');
          if (value_splitted[0].includes('>')) {
            queryFilters += `(${key} >= '${date1}')`
          } else if (value_splitted[1].includes('>')) {
            queryFilters += `(${key} <= '${date2}')`
          } else {
            queryFilters += `(${key} <= '${date2}' AND ${key} >= '${date1}')`
          }
        }
      } else if (key.includes('_')) {
        queryFilters += `xcedula NOT IN (SELECT id FROM maVclientes_productos WHERE cramo = ${body[key]})`
      } else if (typeof body[key] == 'string' && body[key].includes('(LIKE)')) {
        const searchVar = body[key].split('(LIKE)')[0]
        queryFilters += `${table || ''}${key} LIKE '${searchVar}'`
      } else {
        queryFilters += `${table || ''}${key} = ${body[key]}`
      }
      x++
      if (x == bodyKeys.length && string != '------') {
        queryFilters += ' AND '
      }
      if (table == 'lista_clientes.') {
        clientsData = filterItems
      }
    }
  }


  let queryString = ''
  if (string != '------') {
    if (bodyKeys.length == 0) {
      queryFilters += ' WHERE '
    }
    if (table == 'lista_clientes.') {
      queryString = `(xcedula LIKE '${string}' + '%' OR xnombre LIKE '${string}' + '%' OR fnacimiento LIKE '${string}' + '%' OR xtelefono1 LIKE '${string}' + '%' OR xcompania LIKE '${string}' + '%')`
    } else {
      queryString = `(cnpoliza LIKE '${string}' + '%' OR casegurado LIKE '${string}' + '%' OR ctenedor LIKE '${string}' + '%' OR cbeneficiario LIKE '${string}' + '%')`
    }
  }


  let finalQuery = `${initialQuery} ${queryFilters} ${queryString}`

  return finalQuery
}
const setQueryAdd = (string, body, initialQuery, table) => {

  const bodyKeys = Object.keys(body)


  let queryFilters = ''
  let x = 0
  if (bodyKeys.length > 0) {
    for (let key of bodyKeys) {
      queryFilters += ' AND '
      let filterItems = []
      if (key[0].includes('f')) {
        const value_splitted = body[key].split(' - ')
        let date1, date2 = ''
        key = `CONVERT(date, ${table || ''}${key})`
        if (value_splitted.length == 1) {
          date1 = moment(new Date(value_splitted[0])).format('MM-DD-YYYY');
          if (value_splitted[0].includes('>')) {
            queryFilters += `(${key} <= '${date1}')`
          } else {
            queryFilters += `(${key} >= '${date1}')`
          }
        } else {
          date2 = moment(new Date(value_splitted[0])).format('MM-DD-YYYY');
          date1 = moment(new Date(value_splitted[1])).format('MM-DD-YYYY');
          if (value_splitted[0].includes('>')) {
            queryFilters += `(${key} >= '${date1}')`
          } else if (value_splitted[1].includes('>')) {
            queryFilters += `(${key} <= '${date2}')`
          } else {
            queryFilters += `(${key} <= '${date2}' AND ${key} >= '${date1}')`
          }
        }
      } else if (key.includes('_')) {
        queryFilters += `xcedula NOT IN (SELECT id FROM maVclientes_productos WHERE cramo = ${body[key]})`
      } else if (typeof body[key] == 'string' && body[key].includes('(LIKE)')) {
        const searchVar = body[key].split('(LIKE)')[0]
        queryFilters += `${table || ''}${key} LIKE '${searchVar}'`
      } else {
        queryFilters += `${table || ''}${key} = ${body[key]}`
      }
    }
  }


  let queryString = ''
  if (table == 'lista_clientes.') {
    queryString = `(xcedula LIKE '${string}' + '%' OR xnombre LIKE '${string}' + '%' OR fnacimiento LIKE '${string}' + '%' OR xtelefono1 LIKE '${string}' + '%' OR xcompania LIKE '${string}' + '%')`
  } else {
    queryString = `(cnpoliza LIKE '${string}' + '%' OR casegurado LIKE '${string}' + '%' OR ctenedor LIKE '${string}' + '%' OR cbeneficiario LIKE '${string}' + '%')`
  }


  let finalQuery = `${initialQuery} ${queryFilters}`

  return finalQuery
}
const getClients = async (page) => {
  try {
    const pageNum = Math.max(1, parseInt(page, 10) || 1)
    const offsetRows = (pageNum - 1) * 10
    const result = await getAllClients(offsetRows)
    return result
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return { error: err?.message || 'Error al obtener los clientes', code: 500 }
  }
}

const countClients = async () => {
  try {
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT COUNT(orden) AS count from lista_clientes`)
    const resutlR = result.recordsets[0][0].count
    return resutlR
  } catch (err) {
    console.log('Error al Obtener el total de los clientes', err)
    return err
  }
}

const getAllClientsToExport = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT * from lista_clientes`)
    return result.recordset
  } catch (err) {
    console.log('Error al Obtener los clientes', err)
    return err
  }
}

const getProductDetail = async (id, fano, fmes) => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const sysDb = getSysDbName()
    // const query = `SELECT a.*, b.xcliente as xasegurado, trim(b.cid) as cidasegurado, c.xcliente as xtenedor, trim(b.cid) as cidtenedor, (g.cgestor) as cgestor_m, (g.xnombre) as xgestor_m, d.xcanalalt, e.xplan FROM adpoliza a left join ${sysDb}..maclient b on a.casegurado = b.cci_rif left join ${sysDb}..maclient c on a.ctenedor = c.cci_rif left join ${sysDb}..macanalalt d on a.ccanalalt = d.ccanalalt left join maplanes e on a.cplan = e.cplan and a.cramo = e.cramo left join producto_gestor f on f.cproducto = trim(a.cnpoliza) left join magestor g on f.cgestor = g.cgestor WHERE a.cnpoliza = '${id}' and a.fanopol = ${fano} and fmespol = ${fmes}`;
    const query = `SELECT a.*, b.xcliente as xasegurado, trim(b.cid) as cidasegurado, c.xcliente as xtenedor, trim(c.cid) as cidtenedor, (g.cgestor) as cgestor_m, (g.xgestor) as xgestor_m, d.xcanalalt, coalesce(ep.xplan, e.xplan) as xplan FROM ${sysDb}..adpoliza a left join ${sysDb}..maclient b on a.casegurado = b.cci_rif left join ${sysDb}..maclient c on a.ctenedor = c.cci_rif left join ${sysDb}..macanalalt d on a.ccanalalt = d.ccanalalt left join ${sysDb}..maplanes e on a.cplan = e.cplan and a.cramo = e.cramo left join ${sysDb}..maplanes_per ep on a.cplan = ep.cplan and a.cramo = ep.cramo left join ${sysDb}..magestor g on a.cgestor = g.cgestor WHERE a.cnpoliza = '${id}' and a.fanopol = ${fano} and a.fmespol = ${fmes}`;
    console.log(query)
    const result = await sql.query(query)
    if (result.recordset.length > 0) {
      const product = result.recordset[0]

      const query2 = `SELECT * FROM ${sysDb}..adrecibos WHERE cnpoliza = '${product.cnpoliza}' and fanopol = ${product.fanopol} and fmespol =${product.fmespol}`;
      const result2 = await sql.query(query2)
      product.receipts = result2.recordset

      return product
    } else {
      return { error: 'Producto no encontrado', code: 404 }
    }
  } catch (err) {
    console.log('Error al Obtener los datos del producto', err)
    return err
  }
}

const exportGestorProductsData = async (cgestor, filters) => {
  try {
    const sysDb = getSysDbName()
    const iestadoRecibo = filters?.iestadorec
      ? String(filters.iestadorec).replace(/^['"]|['"]$/g, '').trim().toUpperCase()
      : null
    if (filters) {
      delete filters.iestadorec
    }
    const receiptFilter = buildReceiptStatusFilter(sysDb, 'a', iestadoRecibo)
    const receiptFilterClause = receiptFilter ? ` AND ${receiptFilter}` : ''
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    let query = `SELECT 
    trim(a.cnpoliza) as 'N° de Póliza',
    convert(varchar(100),FORMAT(convert(date,a.fingreso),'dd/MM/yyyy')) as 'Fecha de Emisión',
    convert(varchar(100),FORMAT(convert(date,a.fdesde),'dd/MM/yyyy')) as 'Fecha de Inicio',
    convert(varchar(100),FORMAT(convert(date,a.fhasta),'dd/MM/yyyy')) as 'Fecha Fin',
    trim(b.xcliente) as 'Asegurado',
    trim(b.cid) as 'Doc_Asegurado',
    trim((select TOP 1 xtelefono from ${sysDb}..maclient_tel where cci_rif = b.cci_rif)) as 'Telefono_Asegurado',
    trim((select TOP 1 xcorreo from ${sysDb}..maclient_correo where cci_rif = b.cci_rif)) as 'Correo_Asegurado',
    trim(c.xcliente) as 'Tomador',
    trim(c.cid) as 'Doc_Tomador',
    trim((select TOP 1 xtelefono from ${sysDb}..maclient_tel where cci_rif = c.cci_rif)) as 'Telefono_Tomador',
    trim((select TOP 1 xcorreo from ${sysDb}..maclient_correo where cci_rif = c.cci_rif)) as 'Correo_Tomador',
    trim(z.xdescripcion_l) as 'Ramo',
    d.xcanalalt as 'Canal',
    e.xplan as 'Plan',
    case 
      when a.ifrecuencia = 'A' then 'ANUAL'
      when a.ifrecuencia = 'S' then 'SEMESTRAL'
      when a.ifrecuencia = 'T' then 'TRIMESTRAL'
      when a.ifrecuencia = 'C' then 'CUATRIMESTRAL'
      when a.ifrecuencia = 'M' then 'MENSUAL'
      else 'No especificado'
    end as 'Frecuencia',
    case 
      when a.corigen_rel = '07' then 'TARJETAS'
      when a.corigen_rel = '01' then 'PASARELA'
      when (corigen_rel <> '07' OR corigen_rel <> '01') and corigen_rel is not null then 'API'
      else case 
        when a.cprog = 'EmiCAlt' then 'QR'
        when a.cprog = 'MarkPl' then 'QR Marketplace'
        else 'WEB'
      end
    end as 'Origen',
    concat(g.xgestor,' (', g.cgestor, ')') as 'Gestor',
    trim(x.cnrecibo) as 'N° de Recibo',
    case when x.iestadorec = 'P' then 'Pendiente' when x.iestadorec = 'C' then 'Cobrado' when x.iestadorec = 'A' then 'Anulado' when x.iestadorec = 'N' then 'Notificado' else 'N/A' end as 'Estatus del Recibo',
    CONVERT(varchar, CAST(x.mprimabruta AS money), 1) as 'Monto Prima',
    CONVERT(varchar, CAST(x.mprimabrutaext AS money), 1) as 'Monto Prima ($)',
    CONVERT(varchar, CAST(x.mpagado AS money), 1) as 'Monto Pagado',
    CONVERT(varchar, CAST(x.mpagadoext AS money), 1) as 'Monto Pagado ($)',
    convert(varchar(100),FORMAT(convert(date,x.fcobro), 'dd/MM/yyyy')) as 'Fecha de Cobro',
    x.ptasamon_pago as 'Tasa de Cobro'
    FROM ${sysDb}..adpoliza a 
    inner join ${sysDb}..maclient b on a.casegurado = b.cci_rif
    inner join ${sysDb}..maclient c on a.ctenedor = c.cci_rif
    inner join ${sysDb}..adrecibos x on a.cnpoliza = x.cnpoliza and x.fanopol = a.fanopol and x.fmespol = a.fmespol
    left join ${sysDb}..macanalalt d on a.ccanalalt = d.ccanalalt
    inner join ${sysDb}..maramos z on a.cramo = z.cramo
    left join ${sysDb}..maplanes e on a.cplan = e.cplan and a.cramo = e.cramo
    left join ${sysDb}..magestor g on a.cgestor = g.cgestor
    WHERE
    ${!cgestor ? filters.centidad == 'C' ? `a.ccanalalt = ${filters.citem}` : `a.cproductor = ${filters.citem}` : `g.cgestor like '${cgestor}%'`}${receiptFilterClause}
    UNION
    SELECT
    'ZZZTotal' 'N° de Póliza',
    null 'Fecha de Ingreso',
    null 'Fecha de Incio',
    null 'Fecha Fin',
    '' 'Asegurado',
    '' 'Doc_Asegurado',
    '' 'Telefono_Asegurado',
    '' 'Correo_Asegurado',
    '' 'Tomador',
    '' 'Doc_Tomador',
    '' 'Telefono_Tomador',
    '' 'Correo_Tomador',
    null 'Ramo',
    '' 'Canal',
    '' 'Plan',
    '' 'Origen',
    '' 'Frecuencia',
    '' 'Gestor',
    '' 'N° de Recibo',
    '' 'Estatus del Recibo',
    CONVERT(varchar, CAST(sum(x.mprimabruta) AS money), 1) 'Monto Prima',
    CONVERT(varchar, CAST(sum(x.mprimabrutaext) AS money), 1) 'Monto Prima ($)',
    CONVERT(varchar, CAST(sum(x.mpagado) AS money), 1) 'Monto Pagado',
    CONVERT(varchar, CAST(sum(x.mpagadoext) AS money), 1) 'Monto Pagado ($)',
    null 'Fecha de Cobro',
    null 'Tasa de Cobro'
    FROM ${sysDb}..adpoliza a 
    inner join ${sysDb}..adrecibos x on a.cnpoliza = x.cnpoliza and x.fanopol = a.fanopol and x.fmespol = a.fmespol
    left join ${sysDb}..magestor g on a.cgestor = g.cgestor
    WHERE 
    ${!cgestor ? filters.centidad == 'C' ? `a.ccanalalt = ${filters.citem}` : `a.cproductor = ${filters.citem}` : `g.cgestor like '${cgestor}%'`}${receiptFilterClause}`;



    delete filters.citem;
    delete filters.centidad;
    let finalQuery1, finalQuery2
    if (filters != {}) {
      if (query.includes('group by')) {
        const sqlOtrosDetallesD = query.split('group by')
        query = sqlOtrosDetallesD[0]
        finalQuery1 = setQueryAdd('', filters, query, 'a.')
        if (sqlOtrosDetallesD[1].includes('UNION')) {
          const querySplitUnion = sqlOtrosDetallesD[1].split('UNION')
          finalQuery1 = finalQuery1 + 'group by' + querySplitUnion[0]
          sqlOtrosDetallesD[1] = querySplitUnion[1]
          finalQuery2 = setQueryAdd('', filters, sqlOtrosDetallesD[1], 'a.')
          finalQuery2 = ' UNION ' + finalQuery2
          finalQuery1 = finalQuery1 + finalQuery2
        } else {
          finalQuery1 = finalQuery1 + 'group by' + sqlOtrosDetallesD[1]
        }
      } else {
        if (query.includes('UNION')) {
          const querySplitUnion = query.split('UNION')
          // console.log(querySplitUnion);
          finalQuery1 = setQueryAdd('', filters, querySplitUnion[0], 'a.')
          finalQuery2 = setQueryAdd('', filters, querySplitUnion[1], 'a.')
          finalQuery2 = ' UNION ' + finalQuery2
        } else {
          finalQuery1 = setQueryAdd('', filters, query, 'a.')
        }
      }
    } else {
      finalQuery1 = query
    }

    console.log(`${finalQuery1} ${finalQuery2}`)
    const result = await sql.query(`${finalQuery1} ${finalQuery2}`)

    return result.recordset
  } catch (err) {
    console.log('Error al Obtener los datos del producto', err)
    return err
  }
}

const getAllProducts = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const query = `SELECT * FROM maVclientes_productos`;
    const result = await sql.query(query)

    return result.recordset
  } catch (err) {
    console.log('Error al Obtener los productos del cliente', err)
    return err
  }
}

const getAllRecibos = async () => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const query = `SELECT * FROM Recibos_All`;
    const result = await sql.query(query)

    return result.recordset
  } catch (err) {
    console.log('Error al Obtener los productos del cliente', err)
    return err
  }
}

const getProducts = async (rif) => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const query = `SELECT * FROM maVclientes_productos WHERE cci_rif = '${rif}'`;
    const result = await sql.query(query)

    return result.recordsets[0]
  } catch (err) {
    console.log('Error al Obtener los productos del cliente', err)
    return err
  }
}
const getObservations = async (orden) => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const query = `SELECT * FROM clV_Observaciones WHERE orden = ${orden}`;
    const result = await sql.query(query)

    return result.recordsets[0]
  } catch (err) {
    console.log('Error al Obtener las observaciones del cliente', err)
    return err
  }
}

const getReceipts = async (cnpoliza) => {

  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    const result = await sql.query(`SELECT xrecibo, mmonto_ext, xcontrato, fdesde, iestadorec FROM Recibos_All WHERE xcontrato = '${cnpoliza}'`)


    return result.recordsets[0]
  } catch (err) {
    console.log('Error al Obtener los recibos de los productos', err)
    return err
  }
}
const addObservation = async (orden, data) => {
  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    let date = new Date
    date = date.toLocaleDateString('en-US')
    const query = `INSERT into clobservaciones (orden, fobservacion, cusuario, xobservacion, itipoobservacion, cestatus) VALUES (${orden},'${date}', ${data.cusuario}, '${data.xobservacion}', '${data.itipoobservacion}', ${data.cestatus})`
    const result = await sql.query(query)

    //  await sql.close()
    return result.recordsets[0]
  } catch (err) {
    console.log('Error al agregar la Observacion', err)
    return err
  }
}

const getDataUser = async (citem, centidad) => {
  try {
    // make sure that any items are correctly URL encoded in the connection string
    await sql.connect(sqlConfig)
    let date = new Date
    date = date.toLocaleDateString('en-US')
    const sysDb = getSysDbName()
    let query = ''
    if (centidad == 'C') {
      query = `select TRIM(xcanalalt) xuser, * from ${sysDb}..macanalalt where ccanalalt = ${citem}`
    } else {
      query = `select TRIM(xproductor) xuser,  * from ${sysDb}..maproduc where cproductor = ${citem}`
    }
    const result = await sql.query(query)

    //  await sql.close()
    return result.recordsets[0]
  } catch (err) {
    console.log('Error al agregar la Observacion', err)
    return err
  }
}

export default {
  getClients,
  addObservation,
  countClients,
  searchWithTable,
  getAllClientsAndSearch,
  getCountClientsAndSearch,
  getAllClients,
  getProductsByUser,
  getClientData,
  getProducts,
  getAllClientsToExport,
  getAllProducts,
  getProductDetail,
  exportGestorProductsData,
  getAllRecibos,
  getObservations,
  getDashboardClientData,
  getReceipts,
  setAllClients,
  getCompanies,
  getReports,
  getSystemData,
  getDataUser
}