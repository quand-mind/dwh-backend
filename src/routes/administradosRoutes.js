import express from 'express';
import administradosController from '../controllers/administradosController.js';

const router = express.Router();

router
  .get('/', administradosController.getAllAdministrados)
  .post('/', administradosController.createAdministrado)
  .put('/:id', administradosController.updateAdministrado)
  .delete('/:id', administradosController.deleteAdministrado)
  .post('/polizas', administradosController.getPolizasAdministrador)
  .get('/polizas/:cnpoliza/:fanopol/:fmespol/recibos', administradosController.getRecibosByPoliza)
  .post('/polizas/asignar', administradosController.assignAdministradoToPoliza)
  .post('/polizas/actualizar-comercial', administradosController.updateComercialPoliza)
  .post('/recibos/asignar', administradosController.assignAdministradoToRecibo)
  .post('/recibos/actualizar-comercial', administradosController.updateComercialRecibo);

export default router;
