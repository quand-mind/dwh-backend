import Client from '../db/Client.js';

const setAllClients = async (req, res) => {
  try {
    const clients = await Client.setAllClients();

    if (clients.error) {
      return res.status(clients.code).send({
        status: false,
        message: clients.error
      });
    }

    res.send({ count: clients })

  } catch (error) {

  }
}
const getCountClientsAndSearch = async (req, res) => {
  try {
    const clients = await Client.getCountClientsAndSearch(req.params.string, req.body);

    if (clients.error) {
      return res.status(clients.code).send({
        status: false,
        message: clients.error
      });
    }

    res.send({ count: clients })

  } catch (error) {

  }
}
const getAllClients = async (req, res) => {
  try {
    const clients = await Client.getAllClients(req.params.first);

    if (clients.error) {
      return res.status(clients.code).send({
        status: false,
        message: clients.error
      });
    }


    res.send({ data: clients.length })

  } catch (error) {

  }
}
const searchWithTable = async (req, res) => {
  try {
    const clients = await Client.searchWithTable(req.params.table);

    if (!clients || clients.error || clients instanceof Error || !Array.isArray(clients)) {
      return res.status(clients?.code || 500).send({
        status: false,
        message: clients?.error || clients?.message || 'Error al consultar los datos de la tabla'
      });
    }

    res.send(clients)

  } catch (error) {
    console.error('Error en searchWithTable:', error);
    return res.status(500).send({
      status: false,
      message: error?.message || 'Error al consultar los datos de la tabla'
    });
  }
}
const getSystemData = async (req, res) => {
  try {
    const tableData = await Client.getSystemData(req.params.table);

    if (tableData.error) {
      return res.status(tableData.code).send({
        status: false,
        message: tableData.error
      });
    }


    res.send(tableData)

  } catch (error) {

  }
}
const getCompanies = async (req, res) => {
  try {
    const companies = await Client.getCompanies();

    if (companies.error) {
      return res.status(companies.code).send({
        status: false,
        message: companies.error
      });
    }
    const companiesF = companies.map(element => {
      return { text: element.xorigen, value: element.corigen, clients_url: element.xtabla_export, products_url: element.xtabla_export_polizas, receipts_url: element.xtabla_export_recibos }
    });

    res.send(companiesF)

  } catch (error) {
    console.error(error)
  }
}
const getReports = async (req, res) => {
  try {
    const reports = await Client.getReports();

    if (reports.error) {
      return res.status(reports.code).send({
        status: false,
        message: reports.error
      });
    }
    const reportsF = reports.map(element => {
      let variables = []
      if (element.xvariables) {
        const vars = JSON.parse(element.xvariables)
        variables = vars.vars
      }
      return { text: element.xreporte, value: element.id, url: element.xurl, variables }
    });

    res.send(reportsF)

  } catch (error) {
    console.error(error)
  }
}
const getClientData = async (req, res) => {
  try {
    const client = await Client.getClientData(req.params.orden);

    if (!client || client.error) {
      return res.status(client?.code || 500).send({
        status: false,
        message: client?.error || 'Error al obtener el cliente'
      });
    }

    const observations = await getObservations(client.orden)
    if (Array.isArray(observations)) {
      observations.forEach(observation => {
        observation.fobservacion = new Date(observation.fobservacion).toLocaleDateString('en-GB')
      });
      client.observations = observations
    } else {
      client.observations = []
    }

    res.send({ data: client })

  } catch (error) {
    console.error('Error en getClientData:', error);
    return res.status(500).send({
      status: false,
      message: error?.message || 'Error al obtener el cliente'
    });
  }
}
const getDashboardClientData = async (req, res) => {
  try {
    const clients = await Client.getDashboardClientData();

    if (clients.error) {
      return res.status(clients.code).send({
        status: false,
        message: clients.error
      });
    }
    res.send(clients)

  } catch (error) {

  }
}
const getProductsByUser = async (req, res) => {
  try {
    const products = await Client.getProductsByUser(req.params.cgestor, req.params.page, req.params.string, req.body);
    if (products.error) {
      return res.status(products.code).send({
        status: false,
        message: products.error
      });
    }
    res.send(products)

  } catch (error) {

  }
}
const getClients = async (req, res) => {
  try {
    const data = await Client.getClients(req.params.page);
    if (!data || data.error) {
      return res.status(data?.code || 500).send({
        status: false,
        message: data?.error || 'Error al obtener los clientes'
      });
    }
    const clients = data.records || []
    for (const item of clients) {
      const keys = Object.keys(item)
      for (const key of keys) {
        if (key.charAt(0) == 'i') {
          if (key == 'id') {

          } else if (key == 'iestado_civil') {
            item['v' + key] = { values: ['C', 'S', 'N'], format: ['Casado', 'Soltero', 'No especificado'] }
          } else if (key == 'isexo') {
            item['v' + key] = { values: ['M', 'F', 'N'], format: ['Masculino', 'Femenino', 'No especificado'] }
          } else if (key == 'iestado') {
            item['v' + key] = { values: ['V', 'E'], format: ['Venezolano', 'Extranjero'] }
          }
        }
      }
    }
    res.send({ clients, query: data.query })

  } catch (error) {
    console.error('Error en getClients:', error);
    return res.status(500).send({
      status: false,
      message: error?.message || 'Error al obtener los clientes'
    });
  }
}
const getAllClientsToExport = async (req, res) => {
  try {
    let data = { clientes: null, productos: null, recibos: null }
    data.clientes = await Client.getAllClientsToExport();
    if (data.clientes.error) {
      return res.status(data.clientes.code).send({
        status: false,
        message: data.clientes.error
      });
    }
    data.productos = await Client.getAllProducts();

    if (data.productos.error) {
      return res.status(data.productos.code).send({
        status: false,
        message: data.productos.error
      });
    }

    data.recibos = await Client.getAllRecibos();

    if (data.recibos.error) {
      return res.status(data.recibos.code).send({
        status: false,
        message: data.recibos.error
      });
    }

    res.send(data)

  } catch (error) {

  }
}
const getAllClientsAndSearch = async (req, res) => {
  try {
    const data = await Client.getAllClientsAndSearch(req.params.page, req.params.string, req.body);
    const clients = data.records
    if (clients.error) {
      return res.status(clients.code).send({
        status: false,
        message: clients.error
      });
    }


    res.send({ clients, query: data.query })

  } catch (error) {

  }
}
const countClients = async (req, res) => {
  try {
    const clientsCount = await Client.countClients();
    if (clientsCount.error) {
      return res.status(clientsCount.code).send({
        status: false,
        message: clientsCount.error
      });
    }

    res.send(clientsCount)

  } catch (error) {

  }
}

const getProducts = async (req, res) => {
  try {
    const products = await Client.getProducts(req.params.rif);
    if (products.error) {
      return res.status(products.code).send({
        status: false,
        message: products.error
      });
    }

    for (const product of products) {
      const receipts = await Client.getReceipts(product.xcontrato)
      if (receipts.error) {
        return res.status(receipts.code).send({
          status: false,
          message: receipts.error
        });
      }
      product.receipts = receipts
    }

    res.send(products)

  } catch (error) {

  }
}
const getProductDetail = async (req, res) => {
  try {
    console.log('asdask')
    const productData = await Client.getProductDetail(req.params.id, req.params.fano, req.params.fmes);
    if (productData.error) {
      return res.status(productData.code).send({
        status: false,
        message: productData.error
      });
    }

    res.send(productData)

  } catch (error) {

  }
}
const getObservations = async (orden) => {
  try {
    const observations = await Client.getObservations(orden);
    if (observations.error) {
      return res.status(observations.code).send({
        status: false,
        message: observations.error
      });
    }

    return observations

  } catch (error) {

  }
}
const addObservation = async (req, res) => {
  try {
    const observation = await Client.addObservation(req.params.orden, req.body);
    if (observation.error) {
      return res.status(observation.code).send({
        status: false,
        message: observation.error
      });
    }

    res.send(observation)

  } catch (error) {

  }
}

const getDataUser = async (req, res) => {
  try {
    const data = await Client.getDataUser(req.params.citem, req.params.centidad);
    if (data.error) {
      return res.status(data.code).send({
        status: false,
        message: data.error
      });
    }

    res.send(data)

  } catch (error) {

  }
}
const exportGestorProductsData = async (req, res) => {
  try {
    const data = await Client.exportGestorProductsData(req.body.cgestor, req.body.filters);
    if (data.error) {
      return res.status(data.code).send({
        status: false,
        message: data.error
      });
    }

    res.send(data)

  } catch (error) {

  }
}


export default {
  getAllClients,
  getClients,
  getProductsByUser,
  getAllClientsToExport,
  searchWithTable,
  getClientData,
  countClients,
  getAllClientsAndSearch,
  getCountClientsAndSearch,
  getProducts,
  getProductDetail,
  getDashboardClientData,
  addObservation,
  setAllClients,
  getCompanies,
  getReports,
  getSystemData,
  getDataUser,
  exportGestorProductsData
}