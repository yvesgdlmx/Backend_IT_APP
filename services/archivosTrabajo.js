import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { v2 as cloudinary } from "cloudinary";

let cloudinaryConfigurado = false;

export const parseArchivos = (valor) => {
  try {
    const archivos = JSON.parse(valor || "[]");
    return Array.isArray(archivos) ? archivos : [];
  } catch {
    return [];
  }
};

export const subirArchivoTrabajo = async (ruta, { nombre, mime, tipo }, id = randomUUID()) => {
  if (!process.env.CLOUDINARY_URL) {
    throw Object.assign(new Error("El almacenamiento de adjuntos no está configurado."), { status: 503 });
  }

  const resourceType = tipo === "video" ? "video" : "image";
  try {
    if (!cloudinaryConfigurado) {
      // El SDK puede cargar su configuración antes de que dotenv lea el archivo .env.
      const { cloud_name, api_key, api_secret } = cloudinary.config(true);
      if (!cloud_name || !api_key || !api_secret) throw new Error("Configuración incompleta.");
      cloudinaryConfigurado = true;
    }

    const resultado = await cloudinary.uploader.upload(ruta, {
      public_id: `sistemas_app/trabajo/${id}`,
      resource_type: resourceType,
      overwrite: false,
    });
    if (!resultado.public_id || !resultado.secure_url?.startsWith("https://")) {
      throw new Error("Respuesta incompleta de Cloudinary.");
    }

    return {
      nombre,
      archivo: resultado.public_id,
      url: resultado.secure_url,
      mime,
      tipo,
      tamano: resultado.bytes,
    };
  } catch (error) {
    console.error("Error al subir un adjunto a Cloudinary:", error.http_code || error.code || error.name);
    throw Object.assign(new Error("No se pudo guardar el adjunto en Cloudinary."), { status: 502 });
  }
};

export const descartarArchivosSubidos = async (archivos) => {
  const resultados = await Promise.allSettled(archivos.map((archivo) =>
    cloudinary.uploader.destroy(archivo.archivo, {
      resource_type: archivo.tipo === "video" ? "video" : "image",
    }),
  ));
  if (resultados.some((resultado) => resultado.status === "rejected")) {
    console.error("No se pudieron descartar todos los adjuntos de una operación fallida.");
  }
};

export const limpiarArchivosTemporales = async (files = []) => {
  const resultados = await Promise.allSettled(files.map((file) => unlink(file.path)));
  if (resultados.some((resultado) => resultado.status === "rejected" && resultado.reason.code !== "ENOENT")) {
    console.error("No se pudieron borrar todos los archivos temporales de la solicitud.");
  }
};

export const subirArchivosTrabajo = async (files, subidos) => {
  for (const file of files ?? []) {
    subidos.push(await subirArchivoTrabajo(file.path, {
      nombre: file.originalname,
      mime: file.mimetype,
      tipo: file.mimetype.startsWith("video/") ? "video" : "imagen",
    }));
  }
};
