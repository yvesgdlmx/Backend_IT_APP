import { Op } from "sequelize";
import ActividadAgenda from "../models/ActividadAgenda.js";
import Usuario from "../models/Usuario.js";
import { enviarCorreo } from "../helpers/enviarCorreo.js";
import { fechaEnZona, iniciarRevisionAgenda, procesarAvisosAgenda } from "./avisosAgenda.js";

const pendientes = (fecha) => ({
  fecha,
  estado: "pendiente",
  [Op.or]: [{ correoNotificadoFecha: null }, { correoNotificadoFecha: { [Op.ne]: fecha } }],
});

const repositorio = {
  async usuariosConPendientes(fecha) {
    const actividades = await ActividadAgenda.findAll({
      attributes: ["usuarioId"], where: pendientes(fecha), group: ["usuarioId"], raw: true,
    });
    return actividades.map((actividad) => actividad.usuarioId);
  },
  async conPendientesBloqueados(usuarioId, fecha, procesar) {
    return ActividadAgenda.sequelize.transaction(async (transaction) => {
      // Serializa los envíos incluso si se ejecutan varias instancias del backend.
      const usuario = await Usuario.findByPk(usuarioId, {
        attributes: ["id", "nombre", "email", "activo"], transaction, lock: transaction.LOCK.UPDATE,
      });
      if (!usuario?.activo) return;
      const actividades = await ActividadAgenda.findAll({
        where: { ...pendientes(fecha), usuarioId },
        order: [["hora", "ASC"], ["titulo", "ASC"]],
        transaction, lock: transaction.LOCK.UPDATE,
      });
      return procesar(usuario, actividades, () => ActividadAgenda.update(
        { correoNotificadoFecha: fecha },
        { where: { id: { [Op.in]: actividades.map((actividad) => actividad.id) }, usuarioId }, transaction }
      ));
    });
  },
};

export const iniciarNotificacionesAgenda = () => {
  if (process.env.AGENDA_EMAIL_ENABLED === "false") return;
  const zona = process.env.AGENDA_TIMEZONE || "America/Mexico_City";
  try {
    fechaEnZona(new Date(), zona);
  } catch {
    console.error("Los avisos de Agenda TI no se iniciaron: AGENDA_TIMEZONE no es válida.");
    return;
  }
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.error("Los avisos de Agenda TI no se iniciaron: falta configurar SMTP_HOST, SMTP_USER o SMTP_PASS.");
    return;
  }
  return iniciarRevisionAgenda({
    revisar: () => procesarAvisosAgenda({
      repositorio, enviar: enviarCorreo, fecha: fechaEnZona(new Date(), zona), zona,
    }),
  });
};
