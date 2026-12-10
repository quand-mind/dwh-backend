import Reports from '../db/Reports.js';

const gestoresPoliza = async (req, res) => {
  try {
    const report = await Reports.gestoresPoliza(req.body);

        if(report?.error) {
          return res.status(report.code || 500).send({
            status: false,
            message: report.error
          });
        }
    res.send(report)

      } catch (error) {

        console.error('Error en gestoresPoliza:', error);
        return res.status(500).send({
          status: false,
          message: error?.message || 'Error al generar el reporte de pólizas por gestores'
        });
      }
    }

    const gestoresRecibos = async (req, res) => {
      try {
        const report = await Reports.gestoresRecibos(req.body);

            if(report?.error) {
              return res.status(report.code || 500).send({
                status: false,
                message: report.error
              });
            }
    res.send(report)

          } catch (error) {

            console.error('Error en gestoresRecibos:', error);
            return res.status(500).send({
              status: false,
              message: error?.message || 'Error al generar el reporte de recibos por gestores'
            });
          }
        }
        const gestoresRecibosProducto = async (req, res) => {
          try {
            const report = await Reports.gestoresRecibosProducto(req.body);

                if(report?.error) {
                  return res.status(report.code || 500).send({
                    status: false,
                    message: report.error
                  });
                }
    res.send(report)

              } catch (error) {

                console.error('Error en gestoresRecibosProducto:', error);
                return res.status(500).send({
                  status: false,
                  message: error?.message || 'Error al generar el reporte de recibos por producto'
                });
              }
            }

            export default {
              gestoresPoliza,
              gestoresRecibos,
              gestoresRecibosProducto
            }