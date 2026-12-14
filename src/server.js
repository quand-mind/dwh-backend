import express from 'express';
import dotenv from 'dotenv/config';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import bodyParser from 'body-parser';
import multer from 'multer';
import sql from 'mssql'
import mysql from 'mysql'
import cron from 'node-cron'
import nodemailer from 'nodemailer';
import sgMail from '@sendgrid/mail';
import Excel from "exceljs";
import fetch from 'node-fetch';
// import {ReportManager, ReportExecutionUrl, ReportService} from 'mssql-ssrs';

import clientRoutes from './routes/clientRoutes.js';
import authRoutes from './routes/authRoutes.js';
import maestrosRoutes from './routes/maestrosRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import graphicsRoutes from './routes/graphicsRoutes.js';
import administradosRoutes from './routes/administradosRoutes.js';
import excelService from './services/excelService.js';
import Surveillance from './db/Surveillance.js'
import reportsController from './controllers/reportsController.js';
import Reports from './db/Reports.js';

const { diskStorage } = multer;
const app = express();
dotenv;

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


// app.use(cors({
//   origin: '*',  // o especifica el dominio permitido
//   methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
//   optionsSuccessStatus: 204,
//   credentials: true ,
//   allowedHeaders: ['Content-Type', 'Authorization', 'x-client-channel'],

// }));

if (process.env.AMBIENTE == 'LOCAL') {
  app.use(cors());
}
app.use(express.json({ limit: '10mb' }));
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));

const port = process.env.PORT || 3000;

const DOCUMENTS_PATH = './public/documents';

// console.log(clientRoutes);

app.use("/clients", clientRoutes);
app.use("/auth", authRoutes);
app.use("/maestros", maestrosRoutes);
app.use("/campaign", campaignRoutes);
app.use("/graphics", graphicsRoutes);
app.use("/reports", reportRoutes);
app.use("/administrados", administradosRoutes);
const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

// Servidor de Reportes

// var url = 'http://pclm083:80/reportserver';
// var reportPath = '/recibos_anuales_2';
// var fileType = 'xlsx'
// var serverConfig = {
//     server: 'serverName',
//     instance: 'serverInstance',
//     isHttps: false, // optional, default: false
//     port: 80, // optional, default: 80
// };

// var ssrs = new ReportManager([]);
// var reportService = new ReportService();

// var auth = {
//   username: 'aquintero',
//   password: '27798623Adqf..',
//   workstation: '', // optional
//   domain: '' // optional
// };
// var parameters = [
//   { Name: 'date', Value: '30/10/2024' },
// ]

// console.log(re);
// await ssrs.start(url, { username: 'sa', password: 'Seguros!' });

app.listen(port, async () => {
  console.log(`Example app listening on port ${port}`)
  // Envio de reportes


  // await ssrs.start(url, auth, null, null);
  // await reportService.start(url, auth, null, null);

  // var re = new ReportExecutionUrl(url, auth, null, null);

  // var params = await reportService.getReportParams(reportPath);
  // // console.log(params);
  // const report = await re.getReport(reportPath, fileType, parameters, null);
  // console.log(report.data);
  // let files = []
  // files.push({filename: `prueba.${fileType}`, content: report.data})
  // const emailHtml = '<h1>Hola</h1>'
  // const transporter = nodemailer.createTransport({
  //   service: 'gmail', // o cualquier otro servicio de correo (e.g., 'yahoo', 'outlook')
  //   auth: {
  //     user: 'themultiacount@gmail.com',
  //     pass: 'kfgb bnad gqpz etux'
  //   }
  // });
  // const mailOptions = {
  //   from: 'La Mundial de Seguros',
  //   to: ['quand.mind@gmail.com'], // Cambia esto por la dirección de destino
  //   // to: ['quand.mind@gmail.com','gidler@lamundialdeseguros.com', 'jperez@lamundialdeseguros.com'], // Cambia esto por la dirección de destino
  //   subject: `Prueba`,
  //   html: emailHtml,
  //   attachments: files
  // };

  // try {
  //   const response = await transporter.sendMail(mailOptions);
  //   console.log('Correo enviado correctamente');
  // } catch (error) {
  //   console.error('Error al enviar el correo:', error.message);
  // }

  // 0 20 0 * * *
  const avisos = await Surveillance.getAvisos()
  if (avisos?.length > 0) {
    for (const aviso of avisos) {
      const frecuencias = aviso.xfrecuencia.split(',')
      for (const frecuencia of frecuencias) {
        cron.schedule(frecuencia, async () => {
          console.log('running task:', aviso.xnombre);
          console.log(aviso.xmensaje, frecuencia);
          await sql.connect(sqlConfig)
          const userGuard = await sql.query(`select top(1) * from prguardias where fhasta >= convert(date, GETDATE())`)
          const userResult = await sql.query(`select cusuario, xnombre + ' ' + xapellido as xnombre, xemail, xcedula from seusuario where cusuario = ${userGuard.recordset[0].cusuario}`)
          // console.log(userResult);
          const result = await sql.query(aviso.xsqlaviso)
          if (result.recordset[0].return == 0) {

            let emailHtml = `
              <style>
                .title {
                  font-size: 16px;
                  font-weight: 700;
                }
              </style>
              <h2>Estimado usuario: ${userResult.recordset[0].xnombre}</h2>    
              <h4 class="title">Se ha presentado un problema en el siguiente proceso:</h4>
              <h5 style="text-transform: uppercase;">${aviso.xmensaje}</h5>
              <p>Por favor, revise el proceso en la brevedad posible para solventar los problemas presentados.</p>
              </h2>
            `
            if (aviso.xsqlreporte) {
              const querys = aviso.xsqlreporte.split('-----')
              emailHtml += `<h5>Aquí algunos detalles del problema encontrado</h5>`
              for (const query of querys) {
                const report = await sql.query(query)
                emailHtml += `<div>`
                for (const element of report.recordset) {
                  const entries = Object.entries(element)
                  emailHtml += `<div style="display:flex; flex-direction:column; gap:5px;">`
                  for (const entry of entries) {
                    for (const text of entry) {
                      emailHtml += `<span style="margin-right: 5px">${text}</span>`
                    }
                  }
                  emailHtml += `</div>`
                }
                emailHtml += `</div>`
              }

            }
            emailHtml += `<p>De parte del equipo de  <b style="font-weight: 700px; font-style:italic;">Exelixi</b></p>`
            const transporter = nodemailer.createTransport({
              service: 'gmail', // o cualquier otro servicio de correo (e.g., 'yahoo', 'outlook')
              auth: {
                user: 'themultiacount@gmail.com',
                pass: 'kfgb bnad gqpz etux'
              }
            });
            const mailOptions = {
              from: 'La Mundial de Seguros',
              // to: ['quand.mind@gmail.com'], // Cambia esto por la dirección de destino
              to: ['quand.mind@gmail.com', userResult.recordset[0].xemail], // Cambia esto por la dirección de destino
              subject: `Problemas en proceso de ${aviso.xnombre}`,
              html: emailHtml
            };
            try {
              const response = await transporter.sendMail(mailOptions);
              console.log('Correo enviado correctamente');
              if (aviso.bcorreccion) {
                await Surveillance.correccionSQL(aviso.xsqlcorreccion)
              }
            } catch (error) {
              console.error('Error al enviar el correo:', error.message);
            }
          }
        })
      }

    }
  }
  // cron.schedule('0 0 5 * * *', async () => {
  //   console.log('running task: Reportes Diarios');

  //   const responseGraphics = await fetch(process.env.API_URL_PROD + '/graphics/getData/1', {
  //     method: "GET",
  //     headers: {"Content-type": "application/json;charset=UTF-8"}
  //   })
  //   const graphicsAll = await responseGraphics.json()
  //   const graphics = graphicsAll.filter(graphic => graphic.bexportdiario)
  //   let date = new Date(new Date().setDate(new Date().getDate()-1));
  //   let emailHtml = `
  //     <style>
  //       .title {
  //         font-size: 16px;
  //         font-weight: 700;
  //       }
  //     </style>
  //     <h2>Saludos</h2>    
  //     <h4 class="title">En el siguiente correo se envía los reportes diarios de:</h4>            
  //   `;
  //   const excelFiles = []
  //   emailHtml += '<h2>'
  //   let x = 1
  //   for (const graphic of graphics) {
  //     console.log(`running report: ${graphic.xnombre}`); 
  //     const responseFilters = await fetch(`${process.env.API_URL_PROD}/graphics/${graphic.id}/getFilters`, {
  //       method: "GET",
  //       headers: {"Content-type": "application/json;charset=UTF-8"}
  //     })
  //     const filters = await responseFilters.json()
  //     for (const filter of filters) {
  //       if(filter.bexport_total_key) {
  //         filter.controlValue = date.toLocaleDateString('en-CA')
  //         const requestVar = {value: filter.controlValue, key: filter.key, binverso: filter.binverso}
  //         const responseExportTotal = await fetch(`${process.env.API_URL_PROD}/graphics/exportTotal`, {
  //           method: "POST",
  //           headers: {"Content-type": "application/json;charset=UTF-8"},
  //           body: JSON.stringify({
  //               requestVar: requestVar,
  //               id: graphic.id
  //           })
  //         })
  //         const exportTotal = await responseExportTotal.json()
  //         const excelFile = await excelService.exportAllToExcel(exportTotal.items, `dwh_reporte_total_${graphic.xidgrafico}-${date.toLocaleDateString('en-US')}`, graphic.xnombre)
  //         excelFiles.push({filename: `La Mundial de Seguros C.A, reporte_total_${graphic.xidgrafico}-${date.toLocaleDateString('en-US')}.xlsx`, content: Buffer.from(excelFile)})
  //       }

  //     }
  //     emailHtml += `${graphic.xnombre}`
  //     if(x < graphics.length) {
  //       emailHtml += ' - '
  //     }
  //     x++
  //   }
  //   emailHtml += `</h2>
  //   <p>De parte del equipo de  <b style="font-weight: 700px; font-style:italic;">Exelixi</b></p>
  //   `
  //   const transporter = nodemailer.createTransport({
  //     service: 'gmail', // o cualquier otro servicio de correo (e.g., 'yahoo', 'outlook')
  //     auth: {
  //       user: 'themultiacount@gmail.com',
  //       pass: 'kfgb bnad gqpz etux'
  //     }
  //   });
  //   const mailOptions = {
  //     from: 'La Mundial de Seguros',
  //     // to: ['quand.mind@gmail.com'], // Cambia esto por la dirección de destino
  //     to: [
  //       'quand.mind@gmail.com',
  //       'gidler@lamundialdeseguros.com',
  //       'jperez@lamundialdeseguros.com',
  //       'fbelisario@lamundialdeseguros.com',
  //       'hmartinez@lamundialdeseguros.com',
  //       'clorenzo@lamundialdeseguros.com',
  //       'jmatute@lamundialdeseguros.com',
  //       'lmoreno@lamundialdeseguros.com',
  //       'lbarraez@lamundialdeseguros.com',
  //       'areyes@lamundialdeseguros.com',
  //       'rmunoz@lamundialdeseguros.com',
  //       'chernandez@lamundialdeseguros.com'
  //     ], // Cambia esto por la dirección de destino
  //     subject: `Reportes del día ${date.toLocaleDateString('en-US')}`,
  //     html: emailHtml,
  //     attachments: excelFiles
  //   };
  //   try {
  //     const response = await transporter.sendMail(mailOptions);
  //     console.log('Correo enviado correctamente');
  //   } catch (error) {
  //     console.error('Error al enviar el correo:', error.message);
  //   }
  //   // console.log(result);

  // });
  cron.schedule('0 0 0 1 * *', async () => {
    // Cambiar aqui la funcion    

    // let correctedStartDate = new Date(date.setDate(date.getDate()+1)) 

    console.log('running task: Definicion de Guardias');

    let emailHtml = ``

    const weeks = 4
    let newDate = null
    for (let week = 1; week <= weeks; week++) {

      let object = await Surveillance.getAvailableGuards(week)
      let userAvailable = object.user
      newDate = object.date
      if (week == 1) {
        emailHtml = `
          <style>
          .title {
            font-size: 16px;
            font-weight: 700;
            }
            </style>
            <h2>Saludos</h2>
            <h4 class="title">En el siguiente correo se informa sobre la rotacion de guardias</h4>
          `;
      }
      const userGuard = await Surveillance.setGuard(await userAvailable.cusuario, newDate)
      console.log('Usuario que tiene que estar de guardia:', await userAvailable.xnombre);
      emailHtml += `
      <h5>Usuario asignado para estar de guardia entre los dias ${userGuard.fdesde} y ${userGuard.fhasta}: <b style="text-transfrom: uppercase;">${userAvailable.xnombre}</b></h5>
      `
      console.log(`fecha de guardia ${week}`, newDate)
    }
    const transporter = nodemailer.createTransport({
      service: 'gmail', // o cualquier otro servicio de correo (e.g., 'yahoo', 'outlook')
      auth: {
        user: 'themultiacount@gmail.com',
        pass: 'kfgb bnad gqpz etux'
      }
    });
    const mailOptions = {
      from: 'La Mundial de Seguros',
      // to: ['quand.mind@gmail.com'], // Cambia esto por la dirección de destino
      to: [
        'quand.mind@gmail.com',
        'andres.quintero@exelixitech.com',
        'jesus.obando@exelixitech.com',
        'yennifergrau@grupodigifarm.com',
        'graciela.idler@exelixitech.com',
        'franjhely.araujo@exelixitech.com',
        'gabriel.estacio@exelixitech.com',
        'hamilton.leon@exelixitech.com',
        'angel.estrada@exelixitech.com',
        // 'jalen@lamundialdeseguros.com',
        // 'ralen@lamundialdeseguros.com',
        // 'marismendi@lamundialdeseguros.com',
      ], // Cambia esto por la dirección de destino
      subject: `Asignación de las guardias`,
      html: emailHtml
    };
    try {
      const response = await transporter.sendMail(mailOptions);
      console.log('Correo enviado correctamente');
    } catch (error) {
      console.error('Error al enviar el correo:', error.message);
    }

  })

  // cron.schedule('0 0 9 * * *', async() => {
  //   const date = new Date()
  //   const finicio = new Date(date.getFullYear(), 1, 1).toLocaleDateString('en-US');
  //   const ffin =  new Date().toLocaleDateString('en-US')

  //   let emailHtml = ``
  //   //Gestores
  //   console.log(`running report: gestores`); 
  //   const excelFiles = []

  //   const responsePoliza = await Reports.gestoresPoliza({finicio, ffin})
  //   const responseRecibos = await Reports.gestoresRecibos({finicio, ffin})
  //   const dataFile = [
  //     {label: 'POLIZAS', data: responsePoliza},
  //     {label: 'RECIBOS', data: responseRecibos}
  //   ]
  //   const excelFilePoliza = await excelService.exportAllToExcel(dataFile, `dwh_reporte_total_gestores_poliza-${finicio}-${ffin}`, 'Gestores (Poliza y Recibos)')
  //   excelFiles.push({filename: `La Mundial de Seguros C.A, reporte_total_gestores-${finicio}-${ffin}.xlsx`, content: Buffer.from(excelFilePoliza)})

  //   emailHtml += `
  //     <style>
  //       .title {
  //       font-size: 16px;
  //       font-weight: 700;
  //       }
  //     </style>
  //     <h2>Saludos</h2>
  //     <h4 class="title">En el siguiente correo se envía el reporte diario de</h4>
  //     <h2 class="title">Gestores</h2>
  //     <p>De parte del equipo de  <b style="font-weight: 700px; font-style:italic;">Exelixi</b></p>
  //   `;
  //   const transporter = nodemailer.createTransport({
  //     service: 'gmail', // o cualquier otro servicio de correo (e.g., 'yahoo', 'outlook')
  //     auth: {
  //       user: 'themultiacount@gmail.com',
  //       pass: 'kfgb bnad gqpz etux'
  //     }
  //   });
  //   const mailOptions = {
  //     from: 'La Mundial de Seguros',
  //     // to: ['quand.mind@gmail.com'], // Cambia esto por la dirección de destino
  //     to: [
  //       'quand.mind@gmail.com',
  //       'andres.quintero@exelixitech.com',
  //       'gabriel.estacio@exelixitech.com',
  //       'hamilton.leon@exelixitech.com',
  //       'lmoreno@lamundialdeseguros.com',
  //       'carmen.sanz@exelixitech.com',
  //       'egarcia@lamundialdeseguros.com',
  //       'graciela.idler@exelixitech.com',
  //       'jquintero@lamundialdeseguros.com',
  //       'jfernandez@lamundialdeseguros.com',
  //       'jizquierdo@lamundialdeseguros.com',
  //     ],
  //     subject: `Reporte de Gestores`,
  //     html: emailHtml,
  //     attachments: excelFiles
  //   };
  //   try {
  //     const response = await transporter.sendMail(mailOptions);
  //     console.log('Correo enviado correctamente');
  //   } catch (error) {
  //     console.error('Error al enviar el correo:', error.message);
  //   }

  // })
})



// app.get('/', (req, res) => {
//   res.send('hello')
// })


