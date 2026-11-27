import EspacioTrabajo from "../models/EspacioTrabajo.js";
import {
  descartarArchivosSubidos,
  limpiarArchivosTemporales,
  parseArchivos,
  subirArchivosTrabajo,
} from "../services/archivosTrabajo.js";

const tiposPermitidos = ["actividad", "nota", "apunte"];
const prioridadesPermitidas = ["baja", "media", "alta"];
const estadosPermitidos = ["pendiente", "completada"];

const serializarItem = (item) => {
  const plano = item.toJSON();
  return {
    ...plano,
    archivos: parseArchivos(plano.archivos),
  };
};

const buscarItemUsuario = async (id, usuarioId, opciones) => {
  const item = await EspacioTrabajo.findOne({
    where: {
      id,
      usuarioId,
    },
    ...opciones,
  });

  return item;
};

export const obtenerItemsTrabajo = async (req, res) => {
  try {
    const where = { usuarioId: req.usuario.id };

    if (tiposPermitidos.includes(req.query.tipo)) {
      where.tipo = req.query.tipo;
    }

    const items = await EspacioTrabajo.findAll({
      where,
      order: [
        ["estado", "ASC"],
        ["createdAt", "DESC"],
      ],
    });

    res.json(items.map(serializarItem));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const crearItemTrabajo = async (req, res) => {
  const nuevosArchivos = [];
  let guardando = false;
  let item;
  try {
    const { tipo, titulo, contenido, prioridad, fechaLimite } = req.body;

    if (!tiposPermitidos.includes(tipo)) {
      return res.status(400).json({ error: "Tipo no valido." });
    }

    if (!titulo?.trim()) {
      return res.status(400).json({ error: "El titulo es obligatorio." });
    }

    const valores = {
      usuarioId: req.usuario.id,
      tipo,
      titulo: titulo.trim(),
      contenido: contenido?.trim() || "",
      prioridad: prioridadesPermitidas.includes(prioridad) ? prioridad : "media",
      fechaLimite: fechaLimite || null,
    };
    await subirArchivosTrabajo(req.files, nuevosArchivos);
    guardando = true;
    item = await EspacioTrabajo.create({ ...valores, archivos: JSON.stringify(nuevosArchivos) });
  } catch (error) {
    if (!guardando) await descartarArchivosSubidos(nuevosArchivos);
    return res.status(error.status || 400).json({ error: error.message });
  } finally {
    await limpiarArchivosTemporales(req.files);
  }

  res.status(201).json(serializarItem(item));
};

export const actualizarItemTrabajo = async (req, res) => {
  const nuevosArchivos = [];
  let guardando = false;
  let item;
  try {
    item = await buscarItemUsuario(req.params.id, req.usuario.id);

    if (!item) {
      return res.status(404).json({ error: "Registro no encontrado." });
    }

    const cambios = {};

    if (req.body.titulo !== undefined) cambios.titulo = req.body.titulo.trim();
    if (req.body.contenido !== undefined) cambios.contenido = req.body.contenido.trim();
    if (prioridadesPermitidas.includes(req.body.prioridad)) cambios.prioridad = req.body.prioridad;
    if (estadosPermitidos.includes(req.body.estado)) cambios.estado = req.body.estado;
    if (req.body.fechaLimite !== undefined) cambios.fechaLimite = req.body.fechaLimite || null;

    await subirArchivosTrabajo(req.files, nuevosArchivos);
    guardando = true;
    if (nuevosArchivos.length === 0) {
      await item.update(cambios);
    } else {
      item = await EspacioTrabajo.sequelize.transaction(async (transaction) => {
        const actual = await buscarItemUsuario(req.params.id, req.usuario.id, { transaction, lock: true });
        if (!actual) return null;

        const archivos = [...parseArchivos(actual.archivos), ...nuevosArchivos];
        return actual.update({ ...cambios, archivos: JSON.stringify(archivos) }, { transaction });
      });
    }

    if (!item) {
      await descartarArchivosSubidos(nuevosArchivos);
      return res.status(404).json({ error: "Registro no encontrado." });
    }
  } catch (error) {
    if (!guardando) await descartarArchivosSubidos(nuevosArchivos);
    return res.status(error.status || 400).json({ error: error.message });
  } finally {
    await limpiarArchivosTemporales(req.files);
  }

  res.json(serializarItem(item));
};

export const completarActividad = async (req, res) => {
  try {
    const item = await buscarItemUsuario(req.params.id, req.usuario.id);

    if (!item) {
      return res.status(404).json({ error: "Actividad no encontrada." });
    }

    if (item.tipo !== "actividad") {
      return res.status(400).json({ error: "Solo las actividades se pueden completar." });
    }

    await item.update({
      estado: item.estado === "completada" ? "pendiente" : "completada",
    });

    res.json(serializarItem(item));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const eliminarItemTrabajo = async (req, res) => {
  try {
    const item = await buscarItemUsuario(req.params.id, req.usuario.id);

    if (!item) {
      return res.status(404).json({ error: "Registro no encontrado." });
    }

    await item.destroy();

    res.json({ mensaje: "Registro eliminado correctamente." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
