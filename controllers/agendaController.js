import ActividadAgenda from "../models/ActividadAgenda.js";
import { DataTypes } from "sequelize";
import { randomUUID } from "node:crypto";
import { generarFechasAgenda } from "../utils/recurrenciaAgenda.js";

const tiposPermitidos = ["tarea", "mantenimiento", "renovacion", "reunion", "recordatorio"];
const prioridadesPermitidas = ["baja", "media", "alta"];
const estadosPermitidos = ["pendiente", "completada", "cancelada"];
const entidadesPermitidas = ["ninguna", "licencia", "cuenta", "dispositivo", "credencial"];
let esquemaAgendaPromise = null;

const asegurarEsquemaAgenda = async () => {
  if (!esquemaAgendaPromise) {
    esquemaAgendaPromise = (async () => {
      const queryInterface = ActividadAgenda.sequelize.getQueryInterface();
      const tablaAgenda = ActividadAgenda.getTableName();

      try {
        const tabla = await queryInterface.describeTable(tablaAgenda);

        if (!tabla.correoNotificadoFecha) {
          await queryInterface.addColumn(tablaAgenda, "correoNotificadoFecha", {
            type: DataTypes.DATEONLY,
            allowNull: true,
          });
        }

        if (!tabla.serieId) {
          await queryInterface.addColumn(tablaAgenda, "serieId", {
            type: DataTypes.UUID,
            allowNull: true,
          });
        }

        if (!tabla.fechaRealizacion) {
          await queryInterface.addColumn(tablaAgenda, "fechaRealizacion", {
            type: DataTypes.DATEONLY,
            allowNull: true,
          });
        }
      } catch (error) {
        const tablaNoExiste =
          error?.original?.code === "ER_NO_SUCH_TABLE" ||
          error?.message?.includes(`No description found for "${tablaAgenda}" table`);
        const columnaYaExiste = error?.original?.code === "ER_DUP_FIELDNAME";

        if (!tablaNoExiste && !columnaYaExiste) {
          throw error;
        }
      }
    })();
  }

  try {
    await esquemaAgendaPromise;
  } catch (error) {
    esquemaAgendaPromise = null;
    throw error;
  }
};

const limpiarPayload = (body) => ({
  titulo: body.titulo?.trim(),
  descripcion: body.descripcion?.trim() || null,
  fecha: body.fecha || null,
  hora: body.hora || null,
  tipo: tiposPermitidos.includes(body.tipo) ? body.tipo : "tarea",
  prioridad: prioridadesPermitidas.includes(body.prioridad) ? body.prioridad : "media",
  estado: estadosPermitidos.includes(body.estado) ? body.estado : "pendiente",
  fechaRealizacion: body.fechaRealizacion || null,
  responsable: body.responsable?.trim() || null,
  entidadTipo: entidadesPermitidas.includes(body.entidadTipo) ? body.entidadTipo : "ninguna",
  entidadId: body.entidadId?.trim() || null,
  entidadNombre: body.entidadNombre?.trim() || null,
});

const buscarActividadUsuario = async (id, usuarioId) => {
  await asegurarEsquemaAgenda();

  const actividad = await ActividadAgenda.findOne({
    where: {
      id,
      usuarioId,
    },
  });

  return actividad;
};

export const obtenerActividadesAgenda = async (req, res) => {
  try {
    await asegurarEsquemaAgenda();

    const where = { usuarioId: req.usuario.id };

    if (estadosPermitidos.includes(req.query.estado)) {
      where.estado = req.query.estado;
    }

    if (tiposPermitidos.includes(req.query.tipo)) {
      where.tipo = req.query.tipo;
    }

    const actividades = await ActividadAgenda.findAll({
      where,
      order: [
        ["fecha", "ASC"],
        ["hora", "ASC"],
        ["createdAt", "DESC"],
      ],
    });

    res.json(actividades);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const crearActividadAgenda = async (req, res) => {
  try {
    await asegurarEsquemaAgenda();

    const payload = limpiarPayload(req.body);

    if (!payload.titulo) {
      return res.status(400).json({ error: "El titulo es obligatorio." });
    }

    if (!payload.fecha) {
      return res.status(400).json({ error: "La fecha es obligatoria." });
    }

    const fechas = generarFechasAgenda(payload.fecha, req.body.recurrencia);
    if (req.body.recurrencia && req.body.recurrencia.frecuencia !== "ninguna") {
      const serieId = randomUUID();
      const actividades = await ActividadAgenda.sequelize.transaction((transaction) =>
        ActividadAgenda.bulkCreate(fechas.map((fecha) => ({
          ...payload,
          fecha,
          estado: "pendiente",
          fechaRealizacion: null,
          serieId,
          usuarioId: req.usuario.id,
        })), { transaction, validate: true })
      );
      return res.status(201).json(actividades);
    }

    const actividad = await ActividadAgenda.create({
      ...payload,
      usuarioId: req.usuario.id,
    });

    res.status(201).json(actividad);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const actualizarActividadAgenda = async (req, res) => {
  try {
    await asegurarEsquemaAgenda();

    const actividad = await buscarActividadUsuario(req.params.id, req.usuario.id);

    if (!actividad) {
      return res.status(404).json({ error: "Actividad no encontrada." });
    }

    const payload = limpiarPayload(req.body);

    if (!payload.titulo) {
      return res.status(400).json({ error: "El titulo es obligatorio." });
    }

    if (!payload.fecha) {
      return res.status(400).json({ error: "La fecha es obligatoria." });
    }

    await actividad.update(payload);
    res.json(actividad);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const cambiarEstadoActividadAgenda = async (req, res) => {
  try {
    await asegurarEsquemaAgenda();

    const actividad = await buscarActividadUsuario(req.params.id, req.usuario.id);

    if (!actividad) {
      return res.status(404).json({ error: "Actividad no encontrada." });
    }

    const estado = estadosPermitidos.includes(req.body.estado) ? req.body.estado : "completada";
    const cambios = { estado };

    if (estado === "completada") {
      cambios.fechaRealizacion = req.body.fechaRealizacion || actividad.fechaRealizacion || new Date().toISOString().slice(0, 10);
    } else {
      cambios.fechaRealizacion = null;
    }

    await actividad.update(cambios);
    res.json(actividad);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const eliminarActividadAgenda = async (req, res) => {
  try {
    await asegurarEsquemaAgenda();

    const actividad = await buscarActividadUsuario(req.params.id, req.usuario.id);

    if (!actividad) {
      return res.status(404).json({ error: "Actividad no encontrada." });
    }

    await actividad.destroy();

    res.json({ mensaje: "Actividad eliminada correctamente." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
