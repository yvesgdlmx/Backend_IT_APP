import Dispositivos from "../models/Dispositivos.js";

const categorias = [
  { id: "computadoras", nombre: "Computadoras", pistas: ["laptop", "notebook", "desktop", "pc", "computadora", "escritorio"] },
  { id: "monitores", nombre: "Monitores", pistas: ["monitor", "pantalla", "display"] },
  { id: "impresoras", nombre: "Impresoras", pistas: ["impresora", "printer"] },
  { id: "escaneres", nombre: "Escaneres", pistas: ["scanner", "escaner", "escaner"] },
  { id: "red", nombre: "Red", pistas: ["switch", "router", "access point", "ap", "firewall", "red"] },
  { id: "servidores", nombre: "Servidores", pistas: ["servidor", "server", "nas"] },
  { id: "moviles", nombre: "Moviles", pistas: ["tablet", "celular", "telefono", "movil"] },
  { id: "energia", nombre: "Energia", pistas: ["ups", "no break", "nobreak", "regulador"] },
  { id: "otros", nombre: "Otros", pistas: [] },
];

const categoriaDispositivo = (dispositivo) => {
  const texto = `${dispositivo.tipoEquipo || ""} ${dispositivo.nombreSistema || ""}`.toLowerCase();
  return categorias.find((categoria) => categoria.pistas.some((pista) => texto.includes(pista)))?.id || "otros";
};

const calcularDetalleRegistrado = async () => {
  const dispositivos = await Dispositivos.findAll();
  const conteos = categorias.reduce(
    (acc, categoria) => ({
      ...acc,
      [categoria.id]: {
        operacion: 0,
        resguardo: 0,
        mantenimiento: 0,
        baja: 0,
      },
    }),
    {}
  );

  dispositivos.forEach((dispositivo) => {
    const categoriaId = categoriaDispositivo(dispositivo);
    const estado = ["operacion", "resguardo", "mantenimiento", "baja"].includes(dispositivo.estadoInventario)
      ? dispositivo.estadoInventario
      : "operacion";

    conteos[categoriaId][estado] += 1;
  });

  return categorias.map((categoria) => ({
    id: categoria.id,
    nombre: categoria.nombre,
    registrados: Object.values(conteos[categoria.id]).reduce((acc, total) => acc + total, 0),
    operacion: conteos[categoria.id].operacion,
    resguardo: conteos[categoria.id].resguardo,
    mantenimiento: conteos[categoria.id].mantenimiento,
    baja: conteos[categoria.id].baja,
  }));
};

export const previsualizarInventarioEquipos = async (req, res) => {
  try {
    const detalle = await calcularDetalleRegistrado();
    res.json({ detalle });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
