import Administrados from '../db/Administrados.js';

const getAllAdministrados = async (req, res) => {
  try {
    const search = req.query.search || '';
    const data = await Administrados.getAllAdministrados(search);
    res.send(data);
  } catch (error) {
    console.error('Error getAllAdministrados:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const createAdministrado = async (req, res) => {
  try {
    const { xnombre, cci_rif, xcorreo, xtelefono } = req.body;
    if (!xnombre || !String(xnombre).trim() || !cci_rif || !String(cci_rif).trim()) {
      return res.status(400).send({
        status: false,
        message: 'El nombre (xnombre) y la cédula/RIF (cci_rif) son obligatorios.'
      });
    }

    const created = await Administrados.createAdministrado({
      xnombre: String(xnombre),
      cci_rif: String(cci_rif),
      xcorreo: xcorreo ? String(xcorreo) : null,
      xtelefono: xtelefono ? String(xtelefono) : null
    });

    res.status(201).send({ status: true, data: created });
  } catch (error) {
    console.error('Error createAdministrado:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const updateAdministrado = async (req, res) => {
  try {
    const { id } = req.params;
    const { xnombre, cci_rif, xcorreo, xtelefono } = req.body;

    if (!xnombre || !String(xnombre).trim() || !cci_rif || !String(cci_rif).trim()) {
      return res.status(400).send({
        status: false,
        message: 'El nombre (xnombre) y la cédula/RIF (cci_rif) son obligatorios.'
      });
    }

    const updated = await Administrados.updateAdministrado(id, {
      xnombre: String(xnombre),
      cci_rif: String(cci_rif),
      xcorreo: xcorreo ? String(xcorreo) : null,
      xtelefono: xtelefono ? String(xtelefono) : null
    });

    if (!updated) {
      return res.status(404).send({ status: false, message: 'Administrado no encontrado.' });
    }

    res.send({ status: true, data: updated });
  } catch (error) {
    console.error('Error updateAdministrado:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const deleteAdministrado = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await Administrados.deleteAdministrado(id);

    if (result.inUse) {
      return res.status(409).send({
        status: false,
        message: `No se puede eliminar este administrado porque está asignado a ${result.polizasCount} póliza(s) y ${result.recibosCount} recibo(s).`
      });
    }

    if (!result.deleted) {
      return res.status(404).send({ status: false, message: 'Administrado no encontrado.' });
    }

    res.send({ status: true, message: 'Administrado eliminado correctamente.' });
  } catch (error) {
    console.error('Error deleteAdministrado:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const getPolizasAdministrador = async (req, res) => {
  try {
    const result = await Administrados.getPolizasAdministrador(req.body || {});
    res.send(result);
  } catch (error) {
    console.error('Error getPolizasAdministrador:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const getRecibosByPoliza = async (req, res) => {
  try {
    const { cnpoliza, fanopol, fmespol } = req.params;
    const data = await Administrados.getRecibosByPoliza(cnpoliza, fanopol, fmespol);
    res.send({ status: true, data });
  } catch (error) {
    console.error('Error getRecibosByPoliza:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const assignAdministradoToPoliza = async (req, res) => {
  try {
    const { cnpoliza, fanopol, fmespol, id_administrado } = req.body;
    if (!cnpoliza || fanopol === undefined || fmespol === undefined) {
      return res.status(400).send({
        status: false,
        message: 'Los campos cnpoliza, fanopol y fmespol son obligatorios.'
      });
    }

    const result = await Administrados.assignAdministradoToPoliza({
      cnpoliza,
      fanopol,
      fmespol,
      id_administrado
    });

    if (result.error) {
      return res.status(result.code || 400).send({ status: false, message: result.error });
    }

    res.send({ status: true, data: result });
  } catch (error) {
    console.error('Error assignAdministradoToPoliza:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const assignAdministradoToRecibo = async (req, res) => {
  try {
    const { cnrecibo, id_administrado } = req.body;
    if (!cnrecibo) {
      return res.status(400).send({
        status: false,
        message: 'El campo cnrecibo es obligatorio.'
      });
    }

    const result = await Administrados.assignAdministradoToRecibo({
      cnrecibo,
      id_administrado
    });

    if (result.error) {
      return res.status(result.code || 400).send({ status: false, message: result.error });
    }

    res.send({ status: true, data: result });
  } catch (error) {
    console.error('Error assignAdministradoToRecibo:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const updateComercialPoliza = async (req, res) => {
  try {
    const { cnpoliza, fanopol, fmespol, cgercom, cejecta } = req.body;
    if (!cnpoliza || fanopol === undefined || fmespol === undefined) {
      return res.status(400).send({
        status: false,
        message: 'Los campos cnpoliza, fanopol y fmespol son obligatorios.'
      });
    }

    const result = await Administrados.updateComercialPoliza({
      cnpoliza,
      fanopol,
      fmespol,
      cgercom,
      cejecta
    });

    if (result.error) {
      return res.status(result.code || 400).send({ status: false, message: result.error });
    }

    res.send({ status: true, data: result });
  } catch (error) {
    console.error('Error updateComercialPoliza:', error);
    res.status(500).send({ status: false, message: error.message });
  }
};

const updateComercialRecibo = async (req, res) => {
  try {
    const { cnrecibo, cgercom, cejecta } = req.body;
    if (!cnrecibo) {
      return res.status(400).send({
        status: false,
        message: 'El campo cnrecibo es obligatorio.'
      });
    }

    const result = await Administrados.updateComercialRecibo({
      cnrecibo,
      cgercom,
      cejecta
    });

    if (result.error) {
      return res.status(result.code || 400).send({ status: false, message: result.error });
    }

    res.send({ status: true, data: result });
  } catch (error) {
    console.error('Error updateComercialRecibo:', error);
    res.status(500).send({ status: false, message: error.message });
  }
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
