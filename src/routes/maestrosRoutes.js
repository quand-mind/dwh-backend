import express from 'express';

import maestrosController from '../../src/controllers/maestrosController.js';

const router = express.Router();

router
    .get("/ramos", maestrosController.getRamos)
    .get("/origenes", maestrosController.getOrigenes)
    .get("/reports", maestrosController.getReports)
    .get("/productos", maestrosController.getProductos)
    .get("/productores", maestrosController.getProductores)
    .get("/gerentesComerciales", maestrosController.getGerentesComerciales)
    .get("/ejecutivosCuenta", maestrosController.getEjecutivosCuenta)
    .get("/gestores/:citem", maestrosController.getGestores)
    .get("/origenesApi", maestrosController.getOrigenesApi)
    .get("/canalesVenta", maestrosController.getCanalesVenta)
    .get("/subcanales/:ccanal", maestrosController.getSubCanalesVenta)


export default router;