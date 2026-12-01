const formMovimiento = document.getElementById('form-movimiento');
const tituloFormulario = document.getElementById('titulo-formulario');
const btnGuardarMovimiento = document.getElementById('btn-guardar-movimiento');
const btnCancelarEdicion = document.getElementById('btn-cancelar-edicion');

const inputTipo = document.getElementById('tipo');
const inputCategoria = document.getElementById('categoria');
const inputMonto = document.getElementById('monto');
const inputFecha = document.getElementById('fecha');
const inputDescripcion = document.getElementById('descripcion');
const filtroTipo = document.getElementById('filtro-tipo');
const cuerpoTabla = document.getElementById('cuerpo-tabla');
const mensajeAlerta = document.getElementById('mensaje-alerta');

const totalIngresosEl = document.getElementById('total-ingresos');
const totalGastosEl = document.getElementById('total-gastos');
const totalAhorrosEl = document.getElementById('total-ahorros');
const saldoDisponibleEl = document.getElementById('saldo-disponible');

const formMeta = document.getElementById('form-meta');
const inputMeta = document.getElementById('input-meta');
const resumenMetaTexto = document.getElementById('resumen-meta-texto');
const barraMeta = document.getElementById('barra-meta');

let idEnEdicion = null;
let movimientosActuales = [];

function asignarFechaHoy() {
  const hoy = new Date();
  const yyyy = hoy.getFullYear();
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  const dd = String(hoy.getDate()).padStart(2, '0');
  inputFecha.value = `${yyyy}-${mm}-${dd}`;
}

function mostrarAlerta(texto, tipo) {
  mensajeAlerta.textContent = texto;
  mensajeAlerta.className = `alerta ${tipo}`;
}

function ocultarAlerta() {
  mensajeAlerta.textContent = '';
  mensajeAlerta.className = 'alerta oculto';
}

function formatearMoneda(valor) {
  return Number(valor).toLocaleString('es-DO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function salirModoEdicion() {
  idEnEdicion = null;
  tituloFormulario.textContent = 'Registrar movimiento';
  btnGuardarMovimiento.textContent = 'Guardar movimiento';
  btnCancelarEdicion.classList.add('oculto');
  formMovimiento.reset();
  asignarFechaHoy();
}

function iniciarEdicion(mov) {
  ocultarAlerta();
  idEnEdicion = mov.id;
  tituloFormulario.textContent = `Editando movimiento #${mov.id}`;
  btnGuardarMovimiento.textContent = 'Actualizar movimiento';
  btnCancelarEdicion.classList.remove('oculto');

  inputTipo.value = mov.tipo;
  inputCategoria.value = mov.categoria;
  inputMonto.value = mov.monto;
  inputFecha.value = mov.fecha;
  inputDescripcion.value = mov.descripcion;

  formMovimiento.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function validarFormulario() {
  const tipo = inputTipo.value.trim();
  const categoria = inputCategoria.value.trim();
  const monto = Number(inputMonto.value);
  const fecha = inputFecha.value.trim();
  const descripcion = inputDescripcion.value.trim();

  if (!['ingreso', 'gasto', 'ahorro'].includes(tipo)) {
    return 'Debes seleccionar un tipo de movimiento válido.';
  }
  if (!categoria) {
    return 'La categoría no puede estar vacía.';
  }
  if (!Number.isFinite(monto) || monto <= 0) {
    return 'El monto debe ser un número mayor que cero.';
  }
  if (!fecha) {
    return 'Debes indicar una fecha.';
  }
  if (!descripcion) {
    return 'La descripción no puede estar vacía.';
  }

  return null;
}

function renderizarResumen(resumen) {
  totalIngresosEl.textContent = `$${formatearMoneda(resumen.ingresos)}`;
  totalGastosEl.textContent = `$${formatearMoneda(resumen.gastos)}`;
  totalAhorrosEl.textContent = `$${formatearMoneda(resumen.ahorros)}`;
  saldoDisponibleEl.textContent = `$${formatearMoneda(resumen.disponible)}`;
}

function renderizarMetaAhorro(metaAhorro) {
  if (!metaAhorro) return;

  const { metaSemanal, ahorroSemana, porcentaje } = metaAhorro;
  resumenMetaTexto.textContent =
    `Meta: $${formatearMoneda(metaSemanal)} · Ahorrado esta semana: $${formatearMoneda(ahorroSemana)} (${porcentaje}%)`;
  barraMeta.style.width = `${porcentaje}%`;

  if (document.activeElement !== inputMeta && !inputMeta.value) {
    inputMeta.value = metaSemanal > 0 ? metaSemanal : '';
  }
}

function crearCelda(texto, clase) {
  const td = document.createElement('td');
  td.textContent = texto;
  if (clase) {
    td.className = clase;
  }
  return td;
}

function renderizarMovimientos(movimientos) {
  cuerpoTabla.innerHTML = '';
  movimientosActuales = Array.isArray(movimientos) ? movimientos : [];

  if (movimientosActuales.length === 0) {
    const tr = document.createElement('tr');
    const td = crearCelda('No hay movimientos registrados para este filtro.', 'estado-vacio');
    td.colSpan = 6;
    tr.appendChild(td);
    cuerpoTabla.appendChild(tr);
    return;
  }

  for (const mov of movimientosActuales) {
    const tr = document.createElement('tr');

    tr.appendChild(crearCelda(mov.fecha));

    const tdTipo = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `insignia ${mov.tipo}`;
    badge.textContent = mov.tipo;
    tdTipo.appendChild(badge);
    tr.appendChild(tdTipo);

    tr.appendChild(crearCelda(mov.categoria));
    tr.appendChild(crearCelda(mov.descripcion));
    tr.appendChild(crearCelda(`$${formatearMoneda(mov.monto)}`, 'col-monto'));

    const tdAcciones = document.createElement('td');
    tdAcciones.style.display = 'flex';
    tdAcciones.style.gap = '6px';

    const btnEditar = document.createElement('button');
    btnEditar.type = 'button';
    btnEditar.className = 'btn-editar';
    btnEditar.textContent = 'Editar';
    btnEditar.addEventListener('click', () => iniciarEdicion(mov));

    const btnEliminar = document.createElement('button');
    btnEliminar.type = 'button';
    btnEliminar.className = 'btn-eliminar';
    btnEliminar.textContent = 'Eliminar';
    btnEliminar.addEventListener('click', () => eliminarMovimiento(mov.id));

    tdAcciones.appendChild(btnEditar);
    tdAcciones.appendChild(btnEliminar);
    tr.appendChild(tdAcciones);

    cuerpoTabla.appendChild(tr);
  }
}

async function eliminarMovimiento(id) {
  ocultarAlerta();

  try {
    const respuesta = await fetch(`/api/movimientos/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    const data = await respuesta.json();

    if (!respuesta.ok) {
      mostrarAlerta(data.mensaje || 'No se pudo eliminar el movimiento.', 'error');
      return;
    }

    if (idEnEdicion === id) {
      salirModoEdicion();
    }

    mostrarAlerta(data.mensaje || 'Movimiento eliminado correctamente.', 'exito');
    await cargarMovimientos();
  } catch (error) {
    mostrarAlerta('Error de conexión con el servidor al eliminar el movimiento.', 'error');
  }
}

async function cargarMovimientos() {
  const tipoSeleccionado = filtroTipo.value;
  const query = tipoSeleccionado !== 'todos' ? `?tipo=${encodeURIComponent(tipoSeleccionado)}` : '';

  try {
    const respuesta = await fetch(`/api/movimientos${query}`);
    const data = await respuesta.json();

    if (!respuesta.ok) {
      mostrarAlerta(data.mensaje || 'No se pudieron cargar los registros.', 'error');
      return;
    }

    renderizarResumen(data.resumen);
    renderizarMetaAhorro(data.metaAhorro);
    renderizarMovimientos(data.movimientos);
  } catch (error) {
    mostrarAlerta('Error de conexión con el servidor al consultar los registros.', 'error');
  }
}

formMovimiento.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  ocultarAlerta();

  const errorValidacion = validarFormulario();
  if (errorValidacion) {
    mostrarAlerta(errorValidacion, 'error');
    return;
  }

  const payload = {
    tipo: inputTipo.value.trim(),
    categoria: inputCategoria.value.trim(),
    monto: Number(inputMonto.value),
    fecha: inputFecha.value.trim(),
    descripcion: inputDescripcion.value.trim()
  };

  const esEdicion = idEnEdicion !== null;
  const url = esEdicion ? `/api/movimientos/${encodeURIComponent(idEnEdicion)}` : '/api/movimientos';
  const metodo = esEdicion ? 'PUT' : 'POST';

  try {
    const respuesta = await fetch(url, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await respuesta.json();

    if (!respuesta.ok) {
      mostrarAlerta(data.mensaje || 'No se pudo guardar el movimiento.', 'error');
      return;
    }

    mostrarAlerta(
      data.mensaje || (esEdicion ? 'Movimiento actualizado correctamente.' : 'Movimiento guardado correctamente.'),
      'exito'
    );
    salirModoEdicion();
    await cargarMovimientos();
  } catch (error) {
    mostrarAlerta('Error de conexión con el servidor al guardar el movimiento.', 'error');
  }
});

formMeta.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  ocultarAlerta();

  const montoMeta = Number(inputMeta.value);
  if (!Number.isFinite(montoMeta) || montoMeta < 0) {
    mostrarAlerta('Ingresa una meta semanal válida (0 o mayor).', 'error');
    return;
  }

  try {
    const respuesta = await fetch('/api/meta-ahorro', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ montoMeta })
    });
    const data = await respuesta.json();

    if (!respuesta.ok) {
      mostrarAlerta(data.mensaje || 'No se pudo actualizar la meta semanal.', 'error');
      return;
    }

    mostrarAlerta(data.mensaje || 'Meta de ahorro semanal actualizada.', 'exito');
    await cargarMovimientos();
  } catch (error) {
    mostrarAlerta('Error de conexión con el servidor al guardar la meta.', 'error');
  }
});

btnCancelarEdicion.addEventListener('click', () => {
  ocultarAlerta();
  salirModoEdicion();
});

filtroTipo.addEventListener('change', cargarMovimientos);

asignarFechaHoy();
cargarMovimientos();