import Maestros from '../db/Maestros.js';

function compare(a, b) {
  if (a.text < b.text) {
    return -1;
  }
  if (a.text > b.text) {
    return 1;
  }
  return 0;
}

const getRamos = async (req, res) => {
  try {
    const ramos = await Maestros.getAllRamos();

    const data = ramos.map(item => {
      return { text: item.xdescripcion_l, value: item.cramo }
    })


    data.sort(compare);

    data.unshift({ text: 'Sin Filtros', value: '' })

    if (ramos.error) {
      return res.status(ramos.code).send({
        status: false,
        message: ramos.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}
const getGestores = async (req, res) => {
  try {
    const gestores = await Maestros.getGestores(req.params.citem);

    const data = gestores.map(item => {
      return { text: item.xgestor, value: item.cgestor }
    })


    data.sort(compare);

    data.unshift({ text: 'Sin Filtros', value: '' })

    if (gestores.error) {
      return res.status(gestores.code).send({
        status: false,
        message: gestores.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}

const getOrigenes = async (req, res) => {
  try {
    const origenes = await Maestros.getOrigenes();

    const data = origenes.map(item => {
      return { text: item.xorigen, value: item.corigen }
    })
    data.unshift({ text: 'Sin Filtros', value: '' })

    if (origenes.error) {
      return res.status(origenes.code).send({
        status: false,
        message: origenes.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}
const getReports = async (req, res) => {
  try {
    const reports = await Maestros.getReports();

    const data = reports.map(item => {
      return { text: item.xreporte, value: item.id, url: item.xurl, variables: item.variables }
    })
    data.unshift({ text: 'Sin Filtros', value: null, url: null, xvariables: null })

    if (reports.error) {
      return res.status(reports.code).send({
        status: false,
        message: reports.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}
const getOrigenesApi = async (req, res) => {
  try {
    const origenes = await Maestros.getOrigenesApi();

    const data = origenes.map(item => {
      return { text: item.text, value: item.value }
    })
    data.unshift({ text: 'Sin Filtros', value: '' })

    if (origenes.error) {
      return res.status(origenes.code).send({
        status: false,
        message: origenes.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}
const getCanalesVenta = async (req, res) => {
  try {
    const canales = await Maestros.getCanalesVenta();

    const data = canales.map(item => {
      return { text: item.text, value: item.value }
    })
    data.unshift({ text: 'Sin Filtros', value: '' })

    if (canales.error) {
      return res.status(canales.code).send({
        status: false,
        message: canales.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}
const getSubCanalesVenta = async (req, res) => {
  try {
    const subcanales = await Maestros.getSubCanalesVenta(req.params.ccanal);

    const data = subcanales.map(item => {
      return { text: item.text, value: item.value, depends: item.depends }
    })
    data.unshift({ text: 'Sin Filtros', value: '', depends: null })

    if (subcanales.error) {
      return res.status(subcanales.code).send({
        status: false,
        message: subcanales.error
      });
    }
    res.send(data)

  } catch (error) {

  }
}

const getProductos = async (req, res) => {
  try {
    const productos = await Maestros.getProductos();
    const data = productos.map(item => {
      return { text: item.text, value: item.value }
    })
    data.unshift({ text: 'Sin Filtros', value: '' })
    res.send(data)
  }
  catch (error) {
    return res.status(error.code || 500).send({
      status: false,
      message: error.message
    });
  }
}

const getProductores = async (req, res) => {
  try {
    const productores = await Maestros.getProductores();
    if (productores instanceof Error) {
      return res.status(500).send({
        status: false,
        message: productores.message
      });
    }
    const data = productores.map(item => ({
      text: item.text,
      value: item.value
    }));
    data.unshift({ text: 'Sin Filtros', value: '' });
    res.send(data);
  } catch (error) {
    return res.status(error.code || 500).send({
      status: false,
      message: error.message
    });
  }
}

const getGerentesComerciales = async (req, res) => {
  try {
    const gerentes = await Maestros.getGerentesComerciales();
    if (gerentes instanceof Error) {
      return res.status(500).send({
        status: false,
        message: gerentes.message
      });
    }
    const data = gerentes.map(item => ({
      text: item.text,
      value: item.value,
      cid: item.cid
    }));
    data.unshift({ text: 'Sin Filtros', value: '' });
    res.send(data);
  } catch (error) {
    return res.status(error.code || 500).send({
      status: false,
      message: error.message
    });
  }
}

const getEjecutivosCuenta = async (req, res) => {
  try {
    const ejecutivos = await Maestros.getEjecutivosCuenta();
    if (ejecutivos instanceof Error) {
      return res.status(500).send({
        status: false,
        message: ejecutivos.message
      });
    }
    const data = ejecutivos.map(item => ({
      text: item.text,
      value: item.value,
      cid: item.cid
    }));
    data.unshift({ text: 'Sin Filtros', value: '' });
    res.send(data);
  } catch (error) {
    return res.status(error.code || 500).send({
      status: false,
      message: error.message
    });
  }
}


export default {
  getRamos,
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