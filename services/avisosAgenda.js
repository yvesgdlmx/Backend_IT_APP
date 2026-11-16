const escaparHtml = (valor = "") => String(valor).replace(/[&<>"']/g, (caracter) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[caracter]));

export const fechaEnZona = (ahora, zona) => {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(ahora);
  const obtener = (tipo) => partes.find((parte) => parte.type === tipo).value;
  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
};

export const crearCorreoAgenda = (usuario, actividades, fecha, zona) => {
  const lineas = actividades.map((actividad) =>
    `${actividad.hora?.slice(0, 5) || "Sin hora"} — ${actividad.titulo}${actividad.descripcion ? `\n${actividad.descripcion}` : ""}`
  );
  return {
    to: usuario.email,
    subject: `Agenda TI: ${actividades.length} actividad(es) para hoy (${fecha})`,
    text: `Hola, ${usuario.nombre}.\n\nEstas son tus actividades pendientes para hoy, ${fecha} (${zona}):\n\n${lineas.join("\n\n")}\n\nRevisa tu Agenda TI para completarlas o hacer cambios.`,
    html: `<div style="font-family:Arial,sans-serif;color:#334155;max-width:640px;margin:auto"><h2>Tu Agenda TI de hoy</h2><p>Hola, ${escaparHtml(usuario.nombre)}.</p><p>Actividades pendientes para <strong>${fecha}</strong> (${escaparHtml(zona)}):</p><ul>${actividades.map((actividad) => `<li style="margin-bottom:16px"><strong>${escaparHtml(actividad.hora?.slice(0, 5) || "Sin hora")} — ${escaparHtml(actividad.titulo)}</strong>${actividad.descripcion ? `<div style="white-space:pre-wrap">${escaparHtml(actividad.descripcion)}</div>` : ""}</li>`).join("")}</ul><p>Revisa tu Agenda TI para completarlas o hacer cambios.</p></div>`,
  };
};

// El repositorio mantiene el bloqueo por usuario hasta terminar el envío y registrar el aviso.
export const procesarAvisosAgenda = async ({ repositorio, enviar, fecha, zona, logger = console }) => {
  const usuarios = await repositorio.usuariosConPendientes(fecha);
  for (const usuarioId of usuarios) {
    try {
      await repositorio.conPendientesBloqueados(usuarioId, fecha, async (usuario, actividades, marcarEnviadas) => {
        if (!usuario?.activo || !usuario.email || !actividades.length) return;
        await enviar(crearCorreoAgenda(usuario, actividades, fecha, zona));
        await marcarEnviadas();
      });
    } catch (error) {
      // Continúa con los demás usuarios y reintenta este aviso en la siguiente revisión.
      logger.error(`No fue posible enviar el aviso de Agenda TI al usuario ${usuarioId}:`, error.message);
    }
  }
};

export const iniciarRevisionAgenda = ({ revisar, logger = console, intervalo = 60000 }) => {
  let ejecutando = false;
  const ejecutar = async () => {
    if (ejecutando) return;
    ejecutando = true;
    try {
      await revisar();
    } catch (error) {
      logger.error("Error al revisar los avisos de Agenda TI:", error.message);
    } finally {
      ejecutando = false;
    }
  };
  const timer = setInterval(ejecutar, intervalo);
  timer.unref?.();
  void ejecutar();
  return () => clearInterval(timer);
};
