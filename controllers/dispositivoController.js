import Dispositivos from "../models/Dispositivos.js";
import CuentasPadres from "../models/CuentasPadres.js";
import CuentasHijas from "../models/CuentasHijas.js";
import Licencia from "../models/Licencia.js";
import LicenciaDispositivo from "../models/LicenciaDispositivo.js";
import { permiteLicencias } from "../helpers/tiposDispositivo.js";

const includeDispositivos = [
  {
    model: CuentasPadres,
    as: "cuentaPadre",
    attributes: ["id", "correo"],
  },
  {
    model: CuentasHijas,
    as: "cuentaHija",
    attributes: ["id", "correo", "cuentaPadreId"],
  },
  {
    model: LicenciaDispositivo,
    as: "licenciasAsignadas",
    where: { estado: "activa" },
    required: false,
    include: [
      {
        model: Licencia,
        as: "licencia",
        attributes: ["id", "nombre", "proveedor", "plan", "cantidadTotal", "estado"],
      },
    ],
  },
];

const resolverAsignacion = async ({ cuentaPadreId, cuentaHijaId }) => {
  if (cuentaPadreId && cuentaHijaId) {
    throw new Error(
      "Un dispositivo no puede asignarse a cuenta padre y cuenta hija al mismo tiempo.",
    );
  }

  if (!cuentaPadreId && !cuentaHijaId) {
    return {
      cuentaPadreId: null,
      cuentaHijaId: null,
    };
  }

  if (cuentaHijaId) {
    const cuentaHija = await CuentasHijas.findByPk(cuentaHijaId);

    if (!cuentaHija) {
      throw new Error("La cuenta hija seleccionada no existe.");
    }

    return {
      cuentaHijaId: cuentaHija.id,
      cuentaPadreId: null,
    };
  }

  const cuentaPadre = await CuentasPadres.findByPk(cuentaPadreId);

  if (!cuentaPadre) {
    throw new Error("La cuenta padre seleccionada no existe.");
  }

  return {
    cuentaPadreId: cuentaPadre.id,
    cuentaHijaId: null,
  };
};

export const obtenerDispositivos = async (req, res) => {
  try {
    const dispositivos = await Dispositivos.findAll({
      include: includeDispositivos,
      order: [["createdAt", "DESC"]],
    });

    res.json(dispositivos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const obtenerDispositivo = async (req, res) => {
  try {
    const dispositivo = await Dispositivos.findByPk(req.params.id, {
      include: includeDispositivos,
    });

    if (!dispositivo) {
      return res.status(404).json({ error: "Dispositivo no encontrado." });
    }

    res.json(dispositivo);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const crearDispositivo = async (req, res) => {
  try {
    if (Object.hasOwn(req.body, "licenciaIds")) {
      return res.status(400).json({ error: "Gestiona las asignaciones desde la sección Licencias." });
    }

    const { marca, modelo, serie, tipoEquipo, nombreSistema, area, usuarioActual, estadoInventario, observaciones } = req.body;
    const asignacion = await resolverAsignacion(req.body);

    const dispositivo = await Dispositivos.create({
      marca,
      modelo: modelo || null,
      serie: serie || null,
      tipoEquipo,
      nombreSistema,
      area,
      usuarioActual: usuarioActual || null,
      estadoInventario: estadoInventario || "operacion",
      observaciones: observaciones || null,
      ...asignacion,
    });

    const dispositivoCompleto = await Dispositivos.findByPk(dispositivo.id, {
      include: includeDispositivos,
    });

    res.status(201).json(dispositivoCompleto);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const actualizarDispositivo = async (req, res) => {
  try {
    if (Object.hasOwn(req.body, "licenciaIds")) {
      return res.status(400).json({ error: "Gestiona las asignaciones desde la sección Licencias." });
    }

    const dispositivo = await Dispositivos.findByPk(req.params.id);

    if (!dispositivo) {
      return res.status(404).json({ error: "Dispositivo no encontrado." });
    }

    const { marca, modelo, serie, tipoEquipo, nombreSistema, area, usuarioActual, estadoInventario, observaciones } = req.body;
    const asignacion = await resolverAsignacion(req.body);

    if (!permiteLicencias(tipoEquipo ?? dispositivo.tipoEquipo)) {
      const licenciasActivas = await LicenciaDispositivo.count({
        where: { dispositivoId: dispositivo.id, estado: "activa" },
      });

      if (licenciasActivas > 0) {
        return res.status(400).json({
          error: "Libera las licencias de este equipo desde Licencias antes de cambiarlo a un tipo distinto de laptop, PC de escritorio o mini PC.",
        });
      }
    }

    await dispositivo.update({
      marca,
      modelo: modelo || null,
      serie: serie || null,
      tipoEquipo,
      nombreSistema,
      area,
      usuarioActual: usuarioActual || null,
      estadoInventario: estadoInventario || "operacion",
      observaciones: observaciones || null,
      ...asignacion,
    });

    const dispositivoActualizado = await Dispositivos.findByPk(dispositivo.id, {
      include: includeDispositivos,
    });

    res.json(dispositivoActualizado);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const eliminarDispositivo = async (req, res) => {
  try {
    const dispositivo = await Dispositivos.findByPk(req.params.id);

    if (!dispositivo) {
      return res.status(404).json({ error: "Dispositivo no encontrado." });
    }

    await dispositivo.destroy();

    res.json({ mensaje: "Dispositivo eliminado correctamente." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
