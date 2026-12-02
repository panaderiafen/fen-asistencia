// fën asistencia — cierre del mes al día 25 (v5.4.0)
// Solo personas con contrato. Cálculo puro (sin red): lo usa el panel y se puede probar aparte.
//
// Cómo se arma el informe de un mes:
//   • Real: del 1 al día de corte (25), o hasta hoy si se cierra antes.
//   • Proyectado: del día siguiente al fin de mes, se supone el horario pactado ("normal"),
//     salvo lo que se marque: vacaciones, permiso, licencia, libre, falta. Los feriados no se trabajan.
//     Las vacaciones autorizadas en la app se marcan solas.
//   • Las horas extra se cuentan por semana sobre las horas semanales del contrato, igual que el
//     resto del panel (con real + proyectado).
//   • Ajuste del mes anterior: se recalcula el mes anterior completo con lo real de hoy y se resta
//     lo que se informó en su cierre. La diferencia (extras, horas de menos, inasistencias, bonos)
//     se suma o se resta en este informe. Así también entran las correcciones aprobadas después del cierre.
const Cierre = (() => {
  const CORTE = 25;
  const ESTADOS = ['normal', 'vacaciones', 'permiso', 'licencia', 'libre', 'falta', 'feriado'];
  const JUSTIFICADOS = ['vacaciones', 'permiso', 'licencia'];
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const sumar = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return fmt(d); };
  const dow = f => new Date(f + 'T12:00:00').getDay() || 7;   // 1 = lunes … 7 = domingo
  const r2 = n => Math.round(n * 100) / 100;
  const finDeMes = mes => { const [a, m] = mes.split('-').map(Number); return mes + '-' + pad(new Date(a, m, 0).getDate()); };
  const mesAnterior = mes => { const [a, m] = mes.split('-').map(Number); return m === 1 ? (a - 1) + '-12' : a + '-' + pad(m - 1); };
  const minDe = h => +h.slice(0, 2) * 60 + +h.slice(3, 5);
  const horasTramo = t => /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(t || '') ? (minDe(t.slice(6)) - minDe(t.slice(0, 5))) / 60 : 0;
  const semanaDe = f => {   // misma semana ISO que el resto del panel
    const d = new Date(f + 'T12:00:00'); const w = d.getDay() || 7; d.setDate(d.getDate() + 4 - w);
    const ini = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + '-W' + pad(Math.ceil(((d - ini) / 86400000 + 1) / 7));
  };
  const dias = (desde, hasta) => { const out = []; for (let f = desde; f <= hasta; f = sumar(f, 1)) out.push(f); return out; };

  // Lo pactado para un día: el horario de la persona; si no tiene, sus horas semanales repartidas en sus días laborales.
  function tramo(w, f) { return (w.horario || {})[dow(f)] || ''; }
  function pactado(w, f) {
    const h = w.horario || {};
    if (Object.keys(h).length) return horasTramo(h[dow(f)]);
    const n = dow(f), ls = w.diasLaborales === 'L-S';
    const laboral = ls ? n <= 6 : n <= 5;
    return laboral ? (w.horasSemana || 0) / (ls ? 6 : 5) : 0;
  }

  // Días de vacaciones autorizadas o firmadas de una persona
  function diasVacaciones(w, vacaciones) {
    const s = new Set();
    (vacaciones || []).filter(v => v.email === w.email && (v.estado === 'autorizada' || v.estado === 'firmada'))
      .forEach(v => dias(v.desde, v.hasta).forEach(f => s.add(f)));
    return s;
  }

  // Hasta qué día es real (el corte, o hoy si se cierra antes) y desde cuál se proyecta
  function tramos(mes, hoy, corte = CORTE) {
    const desde = mes + '-01', hasta = finDeMes(mes), diaCorte = mes + '-' + pad(Math.min(corte, +hasta.slice(8)));
    const realHasta = hoy && hoy < diaCorte ? (hoy < desde ? sumar(desde, -1) : hoy) : diaCorte;
    return { desde, hasta, diaCorte, realHasta, proyDesde: sumar(realHasta, 1) };
  }

  // Proyección por defecto para los días después del real
  function proyeccionDefecto(w, mes, { hoy, feriados = [], vacaciones = [], corte = CORTE } = {}) {
    const t = tramos(mes, hoy, corte), vac = diasVacaciones(w, vacaciones), fer = new Set(feriados), out = {};
    dias(t.proyDesde, t.hasta).forEach(f => {
      out[f] = fer.has(f) ? 'feriado' : vac.has(f) ? (pactado(w, f) > 0 ? 'vacaciones' : 'libre') : pactado(w, f) > 0 ? 'normal' : 'libre';
    });
    return out;
  }

  // Resumen de una persona en un rango: lo real hasta realHasta y lo proyectado después.
  // marcas: lo que se marcó en el cierre para días que ya pasaron (permiso, licencia, vacaciones, libre): no son inasistencia.
  function resumen(w, { records = [], desde, hasta, realHasta, proy = {}, marcas = {}, feriados = [], bonos = [], vacaciones = [] }) {
    const fer = new Set(feriados), vac = diasVacaciones(w, vacaciones);
    const reales = records.filter(r => r.email === w.email && r.salida && r.fecha >= desde && r.fecha <= realHasta)
      .map(r => ({ fecha: r.fecha, horas: parseFloat(r.horasTrabajadas) || 0, feriado: r.tipoJornada === 'feriado' }));
    const proyectados = Object.keys(proy).filter(f => proy[f] === 'normal' && f > realHasta && f <= hasta)
      .map(f => ({ fecha: f, horas: pactado(w, f), feriado: false, proyectado: true }));
    const todos = reales.concat(proyectados);

    const semanas = {};
    todos.forEach(x => { const k = semanaDe(x.fecha); semanas[k] = (semanas[k] || 0) + x.horas; });
    let totalHoras = 0, horasExtras = 0;
    Object.values(semanas).forEach(h => { totalHoras += h; if (h > w.horasSemana) horasExtras += h - w.horasSemana; });

    const porDia = {};
    reales.forEach(x => { porDia[x.fecha] = (porDia[x.fecha] || 0) + x.horas; });
    const inasistencias = [], justificados = [], horasMenosDetalle = [];
    dias(desde, realHasta).forEach(f => {
      const p = pactado(w, f);
      if (!(p > 0) || fer.has(f)) return;
      if (porDia[f] === undefined) {
        if (vac.has(f)) justificados.push({ fecha: f, estado: 'vacaciones' });
        else if (JUSTIFICADOS.includes(marcas[f]) || marcas[f] === 'libre') justificados.push({ fecha: f, estado: marcas[f] });
        else inasistencias.push(f);
      }
      else if (porDia[f] < p - 0.005) horasMenosDetalle.push({ fecha: f, horas: r2(p - porDia[f]) });
    });
    Object.keys(proy).filter(f => f > realHasta && f <= hasta).sort().forEach(f => {
      if (proy[f] === 'falta') inasistencias.push(f);
      if (JUSTIFICADOS.includes(proy[f])) justificados.push({ fecha: f, estado: proy[f], proyectado: true });
    });
    const feriadosDetalle = reales.filter(x => x.feriado).map(x => ({ fecha: x.fecha, horas: r2(x.horas) }));
    const bonosDetalle = (bonos || []).filter(b => b.email === w.email && b.fecha >= desde && b.fecha <= hasta);
    return {
      totalHoras: r2(totalHoras), horasExtras: r2(horasExtras), horasOrdinarias: r2(totalHoras - horasExtras),
      horasProyectadas: r2(proyectados.reduce((a, x) => a + x.horas, 0)), diasProyectados: proyectados.length,
      horasMenos: r2(horasMenosDetalle.reduce((a, x) => a + x.horas, 0)), horasMenosDetalle,
      inasistencias, justificados,
      horasFeriado: r2(feriadosDetalle.reduce((a, x) => a + x.horas, 0)), feriadosDetalle,
      bonosTotal: Math.round(bonosDetalle.reduce((a, b) => a + (b.monto || 0), 0)), bonosDetalle,
    };
  }

  // Lo que se guarda de cada persona al cerrar (para calcular el ajuste del mes siguiente)
  function guardable(w, r, proy) {
    return { email: w.email, nombre: w.nombre, horasSemana: w.horasSemana, totalHoras: r.totalHoras, horasExtras: r.horasExtras,
             horasMenos: r.horasMenos, inasistencias: r.inasistencias, horasFeriado: r.horasFeriado, bonosTotal: r.bonosTotal, proyeccion: proy };
  }

  // Diferencia entre lo real de hoy y lo informado en el cierre anterior
  function ajuste(guardado, real) {
    const antes = new Set(guardado.inasistencias || []), ahora = new Set(real.inasistencias);
    return {
      horasExtras: r2(real.horasExtras - (guardado.horasExtras || 0)),
      horasMenos: r2(real.horasMenos - (guardado.horasMenos || 0)),
      totalHoras: r2(real.totalHoras - (guardado.totalHoras || 0)),
      horasFeriado: r2(real.horasFeriado - (guardado.horasFeriado || 0)),
      bonosTotal: Math.round(real.bonosTotal - (guardado.bonosTotal || 0)),
      inasistenciasNuevas: real.inasistencias.filter(f => !antes.has(f)),
      inasistenciasQuitadas: [...antes].filter(f => !ahora.has(f)),
    };
  }

  // Todo el cierre de un mes. proyecciones: { email: { fecha: estado } } (lo que se cambió en pantalla).
  function cierreMes({ workers = [], records = [], mes, hoy, proyecciones = {}, feriados = [], bonos = [], vacaciones = [], cierres = [], corte = CORTE }) {
    const t = tramos(mes, hoy, corte);
    const prevMes = mesAnterior(mes), prev = (cierres || []).find(c => c.mes === prevMes && c.datos && Array.isArray(c.datos.personas));
    const personas = workers.filter(w => w.tipo === 'contrato' && w.activo).map(w => {
      const proy = Object.assign(proyeccionDefecto(w, mes, { hoy, feriados, vacaciones, corte }), proyecciones[w.email] || {});
      const mesR = resumen(w, { records, desde: t.desde, hasta: t.hasta, realHasta: t.realHasta, proy, feriados, bonos, vacaciones });
      let aj = null;
      const g = prev && prev.datos.personas.find(x => x.email === w.email);
      if (g) {
        const desdeP = prevMes + '-01', hastaP = finDeMes(prevMes);
        aj = ajuste(g, resumen(w, { records, desde: desdeP, hasta: hastaP, realHasta: hastaP, proy: {}, marcas: g.proyeccion || {}, feriados, bonos, vacaciones }));
      }
      const total = {
        horasExtras: r2(Math.max(0, mesR.horasExtras + (aj ? aj.horasExtras : 0))),
        horasMenos: r2(Math.max(0, mesR.horasMenos + (aj ? aj.horasMenos : 0))),
        inasistencias: mesR.inasistencias.length + (aj ? aj.inasistenciasNuevas.length - aj.inasistenciasQuitadas.length : 0),
        horasFeriado: r2(mesR.horasFeriado + (aj ? aj.horasFeriado : 0)),
        bonosTotal: mesR.bonosTotal + (aj ? aj.bonosTotal : 0),
      };
      return { worker: w, proy, mes: mesR, ajuste: aj, total };
    });
    return { mes, ...t, mesAnterior: prevMes, hayCierreAnterior: !!prev, cierreAnterior: prev || null, personas };
  }

  function datosParaGuardar(c) {
    return { corte: c.diaCorte, realHasta: c.realHasta, personas: c.personas.map(p => guardable(p.worker, p.mes, p.proy)) };
  }

  return { CORTE, ESTADOS, tramos, proyeccionDefecto, resumen, ajuste, cierreMes, datosParaGuardar, pactado, tramo, finDeMes, mesAnterior, dias };
})();
if (typeof module !== 'undefined') module.exports = Cierre;
