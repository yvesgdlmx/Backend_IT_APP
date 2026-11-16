const DIA = 86400000;
const MAX_EVENTOS = 500;

const leerFecha = (valor) => {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new Error("Indica una fecha válida.");
  }
  const fecha = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor) {
    throw new Error("Indica una fecha válida.");
  }
  return fecha;
};

export const generarFechasAgenda = (inicio, regla) => {
  const fechaInicio = leerFecha(inicio);
  if (!regla || regla.frecuencia === "ninguna") return [inicio];
  const { frecuencia, fin } = regla;
  const intervalo = Number(regla.intervalo);
  if (!["dias", "semanas", "meses"].includes(frecuencia) ||
      !Number.isInteger(intervalo) || intervalo < 1 || intervalo > 365) {
    throw new Error("El intervalo de repetición debe estar entre 1 y 365.");
  }
  if (!["cantidad", "fecha"].includes(fin)) throw new Error("Indica cuándo termina la serie.");
  const cantidad = fin === "cantidad" ? Number(regla.cantidad) : null;
  if (fin === "cantidad" && (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_EVENTOS)) {
    throw new Error("La serie debe tener entre 1 y 500 eventos.");
  }
  const hasta = fin === "fecha" ? leerFecha(regla.hasta) : null;
  if (hasta && hasta < fechaInicio) throw new Error("La fecha final debe ser igual o posterior al inicio.");
  const dias = regla.diasSemana;
  if (frecuencia === "semanas" && (!Array.isArray(dias) || !dias.length ||
      dias.some((dia) => !Number.isInteger(dia) || dia < 0 || dia > 6))) {
    throw new Error("Selecciona al menos un día de la semana.");
  }
  const fechas = [];
  // Las semanas se cuentan de lunes a domingo, desde la semana del inicio.
  const lunesInicio = fechaInicio.getTime() - ((fechaInicio.getUTCDay() + 6) % 7) * DIA;
  for (let paso = 0; ; paso += 1) {
    let fecha;
    if (frecuencia === "meses") {
      const mes = new Date(fechaInicio);
      mes.setUTCDate(1);
      mes.setUTCMonth(mes.getUTCMonth() + paso * intervalo);
      const ultimoDia = new Date(Date.UTC(mes.getUTCFullYear(), mes.getUTCMonth() + 1, 0)).getUTCDate();
      mes.setUTCDate(Math.min(fechaInicio.getUTCDate(), ultimoDia));
      fecha = mes;
    } else {
      fecha = new Date(fechaInicio.getTime() + paso * (frecuencia === "dias" ? intervalo : 1) * DIA);
    }
    if (Number.isNaN(fecha.getTime()) || fecha.getUTCFullYear() > 9999) {
      throw new Error("La serie excede el rango de fechas permitido.");
    }
    if (hasta && fecha > hasta) break;
    if (frecuencia === "semanas") {
      const semana = Math.floor((fecha.getTime() - lunesInicio) / (7 * DIA));
      if (semana % intervalo !== 0 || !dias.includes(fecha.getUTCDay())) continue;
    }
    fechas.push(fecha.toISOString().slice(0, 10));
    if (fechas.length > MAX_EVENTOS) throw new Error("La serie supera los 500 eventos. Reduce la fecha final.");
    if (cantidad && fechas.length === cantidad) break;
  }
  if (!fechas.length) throw new Error("No hay eventos entre las fechas y los días seleccionados.");
  return fechas;
};
