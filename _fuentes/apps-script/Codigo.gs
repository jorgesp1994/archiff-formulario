/**
 * ARCHIFF · Fichas de matrícula
 * Recibe la ficha desde la web, genera el PDF (y, si paga en cuotas, el mandato SEPA),
 * lo guarda en Drive, lo envía al alumno, avisa al equipo, lo anota en HubSpot y en la hoja de registro.
 *
 * Se ejecuta con la cuenta de vferrer@archiff.com (aplicación web: "Ejecutar como: yo").
 *
 * Propiedades del script (Configuración del proyecto › Propiedades del script):
 *   SECRET          código secreto que también está en la web
 *   HUBSPOT_TOKEN   clave de servicio de HubSpot (contactos: leer y escribir)
 *   CARPETA_ID      17MrVklqVubL08mYmZx9ACR6EiFYrBxE8  (MATRÍCULAS 2027)
 *   AVISO_ERRORES   julieta@archiff.com
 */

var ZONA = 'Europe/Madrid';
var LOGO_URL = 'https://formularios.archiff.com/assets/logo-archiff.png';
var AZUL = '#2222C2';
var HOJA_REGISTRO = 'Registro de fichas de matrícula';
var COPIA_AVISOS = 'info@archiff.com';

// Carpeta de cada máster dentro de MATRÍCULAS 2027: "<nombre> (<convocatoria>)"
var MASTERS = {
  mba:        { nombre: 'MBA en Gestión de Estudios de Arquitectura e Interiorismo', carpeta: 'MBA 3º Ed.', convs: ["Abril 2027"] },
  mia:        { nombre: 'MIA – Máster en Interiorismo Aplicado, Prácticas Creativas e IA', carpeta: 'MIA', convs: ["Octubre 2027"] },
  da:         { nombre: 'Máster en Dirección de Arte', carpeta: 'Dirección de Arte', convs: ["Abril 2027", "Octubre 2027"] },
  branding:   { nombre: 'Máster en Branding y Estrategia de Marca', carpeta: 'Branding y Estrategia de Marca', convs: ["Abril 2027", "Octubre 2027"] },
  dg:         { nombre: 'Máster en Diseño Gráfico', carpeta: 'Diseño Gráfico', convs: ["Abril 2027", "Octubre 2027"] },
  mobiliario: { nombre: 'Máster en Diseño de Mobiliario', carpeta: 'Diseño de Mobiliario', convs: ["Octubre 2027"] },
  retail:     { nombre: 'Máster en Retail Design y Experiencia Espacial', carpeta: 'Retail Design', convs: ["Abril 2027", "Octubre 2027"] },
  decoracion: { nombre: 'Máster en Decoración de Interiores', carpeta: 'Decoración de Interiores', convs: ["Octubre 2027"] },
  uxui:       { nombre: 'Máster en UX/UI', carpeta: 'UX-UI', convs: ["Octubre 2027"] },
  motion:     { nombre: 'Máster en Motion Graphics', carpeta: 'Motion Graphics', convs: ["Octubre 2027"] },
  eventos:    { nombre: 'Máster en Dirección y Creación de Eventos', carpeta: 'Eventos', convs: ["Octubre 2027"] },
  marketing:  { nombre: 'Máster en Marketing para Creativos', carpeta: 'Marketing para Creativos', convs: ["Octubre 2027"] },
  packaging:  { nombre: 'Máster en Packaging e Identidad de Marca', carpeta: 'Packaging e Identidad de Marca', convs: ["Octubre 2027"] },
  dc:         { nombre: 'Máster en Dirección Creativa', carpeta: 'Dirección Creativa', convs: ["Octubre 2027"] }
};
// Mandato SEPA: código del máster en la referencia (sin espacios ni acentos: lo exige SEPA)
// y número de edición de cada convocatoria. Referencia: ARCHIFF-<código>-<edición>-<nº de alumno>.
var SEPA_REF = {
  mba:        { codigo: 'MBA',               ediciones: { "Abril 2027": 3, "Abril 2028": 4 } },
  mia:        { codigo: 'MIA',               ediciones: { "Octubre 2027": 3, "Octubre 2028": 4 } },
  da:         { codigo: 'DIRECCIONDEARTE',   ediciones: { "Abril 2027": 2, "Octubre 2027": 3 } },
  branding:   { codigo: 'BRANDING',          ediciones: { "Abril 2027": 2, "Octubre 2027": 3 } },
  dg:         { codigo: 'DISENOGRAFICO',     ediciones: { "Abril 2027": 2, "Octubre 2027": 3 } },
  mobiliario: { codigo: 'MOB',               ediciones: { "Octubre 2027": 2 } },
  retail:     { codigo: 'MRE',               ediciones: { "Abril 2027": 2, "Octubre 2027": 3 } },
  decoracion: { codigo: 'DECORACION',        ediciones: { "Octubre 2027": 1 } },
  uxui:       { codigo: 'UXUI',              ediciones: { "Octubre 2027": 1 } },
  motion:     { codigo: 'MOTIONGRAPHICS',    ediciones: { "Octubre 2027": 1 } },
  eventos:    { codigo: 'EVENTOS',           ediciones: { "Octubre 2027": 1 } },
  marketing:  { codigo: 'MARKETING',         ediciones: { "Octubre 2027": 1 } },
  packaging:  { codigo: 'PACKAGING',         ediciones: { "Octubre 2027": 1 } },
  dc:         { codigo: 'DIRECCIONCREATIVA', ediciones: { "Octubre 2027": 1 } }
};
var ACREEDOR = {
  nombre: 'ARCHIFF INTERNATIONAL TECHNOLOGY SL',
  identificador: 'ES98001B72418148',
  direccion: 'AVDA. OESTE 27, 6º, 11ª',
  cpPoblacionProvincia: '46001 Valencia (Valencia)',
  pais: 'España'
};
var COL_SEPA = 10;                       // columna "SEPA" de la hoja de registro

var BANCO = [['Banco', 'BANKINTER'], ['IBAN', 'ES11 0128 0625 0601 0004 6592'], ['BIC/SWIFT', 'BKBKESMMXXX'], ['Titular', 'ARCHIFF INTERNATIONAL TECHNOLOGY SL']];

/* =====================================================================
 * Entrada desde la web
 * ===================================================================== */
function doPost(e) {
  var props = PropertiesService.getScriptProperties();
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return responder(false, 'Datos no válidos'); }
  if (!body || body.secret !== props.getProperty('SECRET')) return responder(false, 'Código no válido');

  var d = body.data || {};
  var lock = LockService.getScriptLock();
  lock.waitLock(60000);
  var errores = [];
  try {
    procesarFicha(d, errores);
  } catch (err) {
    errores.push('Error general: ' + err);
  } finally {
    lock.releaseLock();
  }
  if (errores.length) avisarErrores(d, errores);
  return responder(errores.length === 0, errores.join(' | '));
}

function doGet() { return responder(true, 'Fichas de matrícula Archiff: en marcha'); }

function responder(ok, msg) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok, mensaje: msg || '' })).setMimeType(ContentService.MimeType.JSON);
}

/* =====================================================================
 * Proceso principal
 * ===================================================================== */
function procesarFicha(d, errores) {
  validarDatos(d);
  var raiz = carpetaRaiz(); // lanza error claro si no hay acceso
  var m = MASTERS[d.formacionCode];
  var carpeta = carpetaMaster(raiz, d.formacionCode, d.convocatoria);

  // 1. PDF
  var fecha = new Date(d.fecha || new Date());
  var nombreArchivo = 'Ficha matrícula – ' + d.apellidos + ', ' + d.nombre + ' – ' + m.carpeta + ' – ' + Utilities.formatDate(fecha, ZONA, 'yyyy-MM-dd') + '.pdf';
  var pdf = Utilities.newBlob(htmlPdf(d), 'text/html', 'ficha.html').getAs('application/pdf').setName(nombreArchivo);
  var archivo = carpeta.createFile(pdf);
  var enlacePdf = archivo.getUrl();

  // 1b. Mandato SEPA (solo pago en cuotas). Solo se firma en la ficha: no hay opción de firmar a mano.
  // Si llega sin firma (p. ej. desde una versión antigua de la ficha guardada en el navegador),
  // no se genera el mandato y el aviso interno pide reclamárselo al alumno.
  var sepa = null;
  if (esCuotas(d)) {
    sepa = { firmado: firmaValida(d.sepaFirma), recibido: new Date() };
    if (sepa.firmado) paso(errores, 'Mandato SEPA', function () {
      sepa.referencia = referenciaMandato(raiz, d);
      sepa.huella = huellaMandato(d, sepa);
      var nombreMandato = 'Mandato SEPA – ' + d.apellidos + ', ' + d.nombre + ' – ' + m.carpeta.replace(/\.$/, '') + '.pdf';
      var blob = Utilities.newBlob(htmlMandato(d, sepa, fecha), 'text/html', 'mandato.html').getAs('application/pdf').setName(nombreMandato);
      sepa.archivo = carpeta.createFile(blob);
      sepa.url = sepa.archivo.getUrl();
    });
  }
  var adjuntos = [archivo.getBlob()];
  if (sepa && sepa.archivo) adjuntos.push(sepa.archivo.getBlob());

  // 2. Correo al alumno
  paso(errores, 'Correo al alumno', function () {
    var correo = {
      to: d.email,
      subject: 'Tu matrícula en ' + m.nombre + ' · Archiff',
      name: 'Archiff',
      htmlBody: htmlCorreoAlumno(d, sepa),
      body: textoPlano(htmlCorreoAlumno(d, sepa)),
      attachments: adjuntos
    };
    MailApp.sendEmail(correo);
  });

  // 3. Aviso interno
  paso(errores, 'Aviso interno', function () {
    var para = d.formacionCode === 'mba' ? 'jorge@archiff.com' : 'vferrer@archiff.com';
    MailApp.sendEmail({
      to: para,
      cc: COPIA_AVISOS,
      subject: 'Nueva ficha de matrícula · ' + m.nombre + ' · ' + d.nombre + ' ' + d.apellidos +
        (sepa ? (sepa.firmado ? ' · SEPA firmado' : ' · SEPA SIN FIRMA') : ''),
      name: 'Archiff · Fichas de matrícula',
      htmlBody: htmlAvisoInterno(d, carpeta.getUrl(), enlacePdf, sepa),
      attachments: adjuntos
    });
  });

  // 4. HubSpot: enlaces de los PDF y nota
  paso(errores, 'HubSpot', function () { anotarHubSpot(d, enlacePdf, fecha, sepa); });

  // 5. Hoja de registro
  paso(errores, 'Hoja de registro', function () { anotarRegistro(raiz, d, enlacePdf, fecha, sepa); });
}

function esCuotas(d) { return d.pago === '6' || d.pago === '10'; }

// La firma llega como PNG en base64 desde la ficha. Se rechaza si no es un PNG o es demasiado grande.
// Huella SHA-256 de los datos del mandato y la firma: si alguien cambiara después cualquiera de ellos,
// la huella ya no coincidiría. Se imprime en el propio mandato.
function huellaMandato(d, sepa) {
  var datos = [sepa.referencia, ACREEDOR.identificador, d.titular, d.iban, d.bic || '', direccionDeudor(d).join(' | '),
    d.email, d.fecha || '', d.sepaFirma].join('\n');
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, datos, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function firmaValida(s) {
  return typeof s === 'string' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(s) && s.length < 700000;
}

function paso(errores, nombre, fn) {
  try { fn(); } catch (err) { errores.push(nombre + ': ' + err); }
}

function validarDatos(d) {
  if (!d.email || !d.nombre || !d.apellidos) throw new Error('Faltan nombre, apellidos o correo');
  if (!MASTERS[d.formacionCode]) throw new Error('Formación desconocida: ' + d.formacionCode);
  if (MASTERS[d.formacionCode].convs.indexOf(d.convocatoria) < 0) throw new Error('Convocatoria desconocida: ' + d.convocatoria);
}

/* =====================================================================
 * Drive
 * ===================================================================== */
function carpetaRaiz() {
  var id = PropertiesService.getScriptProperties().getProperty('CARPETA_ID');
  var yo = Session.getEffectiveUser().getEmail();
  try {
    var f = DriveApp.getFolderById(id);
    f.getName();
    return f;
  } catch (err) {
    throw new Error('La cuenta ' + yo + ' no tiene acceso a la carpeta MATRÍCULAS 2027 (ID ' + id + '). Hay que darle acceso de Gestor de contenido en la unidad compartida.');
  }
}

function nombreCarpeta(code, conv) { return MASTERS[code].carpeta + ' (' + conv + ')'; }

function carpetaMaster(raiz, code, conv) {
  var nombre = nombreCarpeta(code, conv);
  var it = raiz.getFoldersByName(nombre);
  if (it.hasNext()) return it.next();
  return raiz.createFolder(nombre); // solo se crea si no existe
}

// Devuelve la primera hoja del registro (la crea si no existe) y se asegura de que tenga la columna "SEPA".
function hojaRegistro(raiz) {
  var it = raiz.getFilesByName(HOJA_REGISTRO), ss;
  if (it.hasNext()) ss = SpreadsheetApp.open(it.next());
  else {
    ss = SpreadsheetApp.create(HOJA_REGISTRO);
    DriveApp.getFileById(ss.getId()).moveTo(raiz);
    ss.getSheets()[0].appendRow(['Fecha', 'Referencia', 'Alumno/a', 'Correo', 'Máster', 'Convocatoria', 'Forma de pago', 'Importe', 'PDF']);
    ss.getSheets()[0].setFrozenRows(1);
  }
  var h = ss.getSheets()[0];
  if (h.getRange(1, COL_SEPA).getValue() !== 'SEPA') h.getRange(1, COL_SEPA).setValue('SEPA');
  h.getRange(1, 1, 1, COL_SEPA).setFontWeight('bold').setBackground('#F1F1FC');
  return h;
}

function anotarRegistro(raiz, d, enlacePdf, fecha, sepa) {
  var hoja = hojaRegistro(raiz), fila = hoja.getLastRow() + 1;
  var textoSepa = !sepa ? 'No aplica'
    : (sepa.firmado ? 'Firmado en la ficha' : 'Sin firma') + (sepa.referencia ? ' – ' + sepa.referencia : '') + (sepa.url ? ' – ' + sepa.url : '');
  // Se escribe como texto para que Sheets no convierta "Octubre 2027" en fecha ni los importes en números.
  hoja.getRange(fila, 1, 1, COL_SEPA).setNumberFormat('@').setValues([[
    Utilities.formatDate(fecha, ZONA, 'dd/MM/yyyy HH:mm'), d.referencia, d.apellidos + ', ' + d.nombre, d.email,
    MASTERS[d.formacionCode].nombre, d.convocatoria, d.pagoTexto, d.importeTexto, enlacePdf, textoSepa
  ]]);
}

/* Referencia del mandato: ARCHIFF-<código>-<edición>-<nº de alumno>, por ejemplo ARCHIFF-MBA-3-01.
 * El nº de alumno es el orden de la ficha dentro de su máster y convocatoria según la hoja de registro
 * (cuenta todas las fichas, también las de pago único). Nunca reutiliza un número ya usado en un mandato.
 * Se calcula dentro del bloqueo de doPost, así que dos fichas simultáneas no pueden recibir el mismo número. */
function referenciaMandato(raiz, d) {
  var cfg = SEPA_REF[d.formacionCode];
  var edicion = cfg && cfg.ediciones[d.convocatoria];
  if (!edicion) throw new Error('Falta el número de edición de ' + d.formacionCode + ' (' + d.convocatoria + ') en SEPA_REF');
  var prefijo = 'ARCHIFF-' + cfg.codigo + '-' + edicion + '-';
  var hoja = hojaRegistro(raiz), n = hoja.getLastRow() - 1, fichas = 0, maximo = 0;
  if (n > 0) {
    hoja.getRange(2, 5, n, COL_SEPA - 4).getDisplayValues().forEach(function (r) {
      if (r[0] === MASTERS[d.formacionCode].nombre && r[1] === d.convocatoria) fichas++;
      var mm = String(r[COL_SEPA - 5]).match(new RegExp(prefijo + '(\\d+)'));
      if (mm) maximo = Math.max(maximo, +mm[1]);
    });
  }
  var num = Math.max(fichas, maximo) + 1;
  return prefijo + (num < 10 ? '0' + num : num);
}

/* =====================================================================
 * HubSpot
 * ===================================================================== */
function hubspot(method, path, payload) {
  var token = PropertiesService.getScriptProperties().getProperty('HUBSPOT_TOKEN');
  var res = UrlFetchApp.fetch('https://api.hubapi.com' + path, {
    method: method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token },
    payload: payload ? JSON.stringify(payload) : undefined
  });
  var code = res.getResponseCode();
  if (code >= 300) throw new Error('HubSpot ' + method + ' ' + path + ' → ' + code + ': ' + res.getContentText().slice(0, 300));
  return res.getContentText() ? JSON.parse(res.getContentText()) : {};
}

function anotarHubSpot(d, enlacePdf, fecha, sepa) {
  // El envío del formulario puede tardar unos segundos en crear el contacto: reintenta.
  var id = null;
  for (var i = 0; i < 6 && !id; i++) {
    var r = hubspot('post', '/crm/v3/objects/contacts/search', {
      filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: d.email }] }], limit: 1
    });
    if (r.results && r.results.length) id = r.results[0].id;
    else Utilities.sleep(5000);
  }
  if (!id) {
    id = hubspot('post', '/crm/v3/objects/contacts', { properties: { email: d.email, firstname: d.nombre, lastname: d.apellidos } }).id;
  }
  hubspot('patch', '/crm/v3/objects/contacts/' + id, { properties: {
    matricula_pdf_url: enlacePdf,
    matricula_sepa_pdf: (sepa && sepa.url) || ''
  } });
  var notaSepa = !sepa ? '' : '<br>Mandato SEPA ' + (sepa.referencia || '') + ': ' + (sepa.firmado ? 'Firmado en la ficha' : 'Sin firma') +
    (sepa.url ? ' – PDF: <a href="' + sepa.url + '">' + sepa.url + '</a>' : '');
  hubspot('post', '/crm/v3/objects/notes', {
    properties: {
      hs_timestamp: new Date().toISOString(),
      hs_note_body: 'Ficha de matrícula enviada al alumno el ' + Utilities.formatDate(fecha, ZONA, 'dd/MM/yyyy') +
        ' – ' + d.pagoTexto + ' – PDF: <a href="' + enlacePdf + '">' + enlacePdf + '</a>' + notaSepa
    },
    associations: [{ to: { id: id }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }] }]
  });
}

/* =====================================================================
 * Avisos de error
 * ===================================================================== */
function avisarErrores(d, errores) {
  var para = PropertiesService.getScriptProperties().getProperty('AVISO_ERRORES') || 'julieta@archiff.com';
  var lineas = [
    'Ha fallado algo al procesar una ficha de matrícula. Los datos sí han llegado a HubSpot.', '',
    'Errores:', '- ' + errores.join('\n- '), '',
    'Referencia: ' + (d.referencia || '—'),
    'Alumno/a: ' + (d.nombre || '') + ' ' + (d.apellidos || ''),
    'Correo: ' + (d.email || '—'),
    'Máster: ' + ((MASTERS[d.formacionCode] || {}).nombre || d.formacionCode || '—') + ' · ' + (d.convocatoria || ''),
    'Forma de pago: ' + (d.pagoTexto || '—')
  ];
  try { MailApp.sendEmail(para, 'ERROR ficha de matrícula · ' + (d.referencia || 'sin referencia'), lineas.join('\n')); } catch (err) { console.error(err); }
}

/* =====================================================================
 * Textos y diseño
 * ===================================================================== */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function euros(n) {
  var cents = Math.round(Number(n) * 100), e = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return e + ',' + ('0' + (cents % 100)).slice(-2) + ' €';
}
function fechaEs(iso) { if (!iso) return '—'; var p = String(iso).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso; }
function ibanBonito(s) { return String(s || '').replace(/(.{4})/g, '$1 ').trim(); }
function textoPlano(html) { return html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|tr|h\d|div)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }

var LOGO_CACHE = null;
function logoDataUri() {
  if (LOGO_CACHE) return LOGO_CACHE;
  try {
    var b = UrlFetchApp.fetch(LOGO_URL).getBlob();
    LOGO_CACHE = 'data:image/png;base64,' + Utilities.base64Encode(b.getBytes());
  } catch (err) { LOGO_CACHE = ''; }
  return LOGO_CACHE;
}
// En los correos se usa la imagen publicada (Gmail bloquea las imágenes incrustadas);
// en el PDF se incrusta, porque el conversor no descarga imágenes de internet.
function logoCorreo(alto) {
  return '<img src="' + LOGO_URL + '" alt="Archiff" height="' + alto + '" style="height:' + alto + 'px;width:auto;display:block;border:0">';
}
function logoHtml(alto) {
  var uri = logoDataUri();
  return uri ? '<img src="' + uri + '" alt="Archiff" style="height:' + alto + 'px">' : '<span style="font-size:' + alto + 'px;font-weight:bold;color:#111118">.archiff</span>';
}

function filasResumen(d) {
  var filas = [
    ['Referencia', d.referencia],
    ['Formación', MASTERS[d.formacionCode].nombre],
    ['Convocatoria', d.convocatoria],
    ['Horario', d.horario],
    ['Precio total', euros(d.precio) + (d.earlyBird ? ' (precio promocional)' : '')],
    ['Reserva abonada', '250,00 €'],
    ['Forma de pago', d.pagoTexto]
  ];
  if (d.pago === 'unico') filas.push(['Importe a transferir', d.importeTexto]);
  else filas.push(['Cuota mensual', d.importeTexto + (d.ultimaCuota && d.ultimaCuota !== d.importe ? ' (última cuota: ' + euros(d.ultimaCuota) + ')' : '')]);
  return filas;
}
function tabla(filas) {
  return '<table style="width:100%;border-collapse:collapse;font-size:13px">' + filas.map(function (f) {
    return '<tr><td style="padding:6px 0;border-bottom:1px solid #E4E4EE;color:#5A5A6B;width:42%">' + esc(f[0]) + '</td>' +
      '<td style="padding:6px 0;border-bottom:1px solid #E4E4EE;font-weight:bold;color:#111118">' + esc(f[1]) + '</td></tr>';
  }).join('') + '</table>';
}
function titulo(t) { return '<h3 style="margin:22px 0 6px;font-size:14px;color:' + AZUL + ';text-transform:uppercase;letter-spacing:.04em">' + esc(t) + '</h3>'; }
function filasBanco(d) { return BANCO.concat([['Concepto', d.concepto]]); }

function htmlPdf(d) {
  var personales = [
    ['Nombre y apellidos', d.nombre + ' ' + d.apellidos], ['Fecha de nacimiento', fechaEs(d.nacimiento)],
    ['Correo electrónico', d.email], ['Teléfono', d.telefono], ['País de domicilio', d.pais], ['Nacionalidad', d.nacionalidad],
    ['Documento', d.tipoDocumento + ' ' + d.numeroDocumento]
  ];
  var factura = [['Factura a nombre de empresa', d.facturaEmpresa ? 'Sí' : 'No']];
  if (d.facturaEmpresa) factura.push(['Razón social', d.razonSocial], ['CIF', d.cif]);
  factura.push(['Domicilio', d.domicilio], ['Población', d.poblacion], ['Provincia', d.provincia], ['Código postal', d.codigoPostal]);

  var pago = d.pago === 'unico'
    ? tabla(filasBanco(d)) + '<p style="font-size:12px;margin:8px 0 0">Plazo máximo para la transferencia: 15 días desde el envío de esta ficha.</p>'
    : tabla([['Titular de la cuenta', d.titular]]
        .concat(d.titularOtro ? [['Dirección del titular', direccionDeudor(d).join(', ')]] : [])
        .concat([['IBAN', ibanBonito(d.iban)], ['BIC', d.bic || '—'], ['Número de cuotas', d.numCuotas],
          ['Mandato SEPA', firmaValida(d.sepaFirma) ? 'Firmado en la ficha' : 'Sin firma']])) +
      '<p style="font-size:12px;margin:8px 0 0">El/la titular autoriza a Archiff a cobrar las cuotas de la matrícula en esta cuenta mediante domiciliación bancaria.</p>';

  var hoy = Utilities.formatDate(new Date(d.fecha || new Date()), ZONA, 'dd/MM/yyyy');
  return '<html><head><meta charset="utf-8"></head><body style="font-family:Arial,Helvetica,sans-serif;color:#111118;margin:28px">' +
    '<table style="width:100%;border-collapse:collapse"><tr><td>' + logoHtml(26) + '</td>' +
    '<td style="text-align:right;font-size:12px;color:#5A5A6B">Ficha de matrícula<br>' + esc(d.referencia) + ' · ' + hoy + '</td></tr></table>' +
    '<div style="height:3px;background:' + AZUL + ';margin:14px 0 4px"></div>' +
    '<h1 style="font-size:22px;color:' + AZUL + ';margin:14px 0 2px">Ficha de matrícula</h1>' +
    '<p style="margin:0;font-size:13px;color:#5A5A6B">' + esc(MASTERS[d.formacionCode].nombre) + ' · ' + esc(d.convocatoria) + '</p>' +
    titulo('Formación') + tabla(filasResumen(d)) +
    titulo('Datos personales') + tabla(personales) +
    titulo('Datos de facturación') + tabla(factura) +
    titulo(d.pago === 'unico' ? 'Pago por transferencia' : 'Domiciliación bancaria') + pago +
    titulo('Consentimientos') + tabla([
      ['Condiciones de matrícula y política de privacidad', 'Aceptadas'],
      ['Comunicaciones comerciales', d.comunicaciones ? 'Sí' : 'No']
    ]) +
    '<table style="width:100%;margin-top:34px;border-collapse:collapse"><tr>' +
    '<td style="width:60%;padding-right:20px"><div style="height:70px;border:1px solid #C9C9D8;border-radius:6px"></div><div style="font-size:12px;color:#5A5A6B;margin-top:4px">Firma del alumno/a</div></td>' +
    '<td><div style="height:70px;border:1px solid #C9C9D8;border-radius:6px"></div><div style="font-size:12px;color:#5A5A6B;margin-top:4px">Fecha</div></td>' +
    '</tr></table>' +
    '<p style="font-size:10px;color:#8E8EA3;margin-top:24px">ARCHIFF INTERNATIONAL TECHNOLOGY SL · info@archiff.com · archiff.com</p>' +
    '</body></html>';
}

function htmlCorreoAlumno(d, sepa) {
  var m = MASTERS[d.formacionCode];
  var pagoTxt = d.pago === 'unico'
    ? '<p>Has elegido el <strong>pago único</strong>. Haz la transferencia de <strong>' + esc(d.importeTexto) + '</strong> en un plazo máximo de <strong>15 días</strong> con estos datos:</p>' + tabla(filasBanco(d))
    : '<p>Has elegido pagar en <strong>' + esc(d.numCuotas) + ' cuotas</strong> de <strong>' + esc(d.importeTexto) + '</strong>. Las cobraremos por <strong>domiciliación bancaria</strong> en la cuenta que nos has indicado (terminada en ' + esc(String(d.iban || '').slice(-4)) + ').</p>';
  if (sepa && sepa.archivo) pagoTxt += '<p>Te adjuntamos tu <strong>mandato SEPA firmado</strong>; no tienes que hacer nada más.</p>';
  var adjunto = sepa && sepa.archivo ? 'tu ficha de matrícula y el mandato SEPA en PDF' : 'tu ficha de matrícula en PDF';
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#111118;font-size:15px;line-height:1.55;max-width:600px">' +
    '<p>' + logoCorreo(22) + '</p>' +
    '<p>Hola, ' + esc(d.nombre) + ':</p>' +
    '<p>¡Gracias por completar tu matrícula en el <strong>' + esc(m.nombre) + '</strong>! Te adjuntamos ' + adjunto + '.</p>' +
    '<h3 style="color:' + AZUL + ';font-size:16px;margin:20px 0 6px">Resumen de tu matrícula</h3>' + tabla(filasResumen(d)) +
    '<div style="margin-top:18px">' + pagoTxt + '</div>' +
    '<p>Si tienes cualquier duda, responde a este correo o escríbenos a info@archiff.com.</p>' +
    '<p>Un abrazo,<br>El equipo de Archiff</p></div>';
}

function htmlAvisoInterno(d, carpetaUrl, pdfUrl, sepa) {
  var filas = [['Alumno/a', d.nombre + ' ' + d.apellidos], ['Correo', d.email], ['Teléfono', d.telefono]].concat(filasResumen(d));
  if (sepa) {
    filas.push(['Mandato SEPA', sepa.firmado ? 'Firmado en la ficha' : 'Sin firma']);
    if (sepa.referencia) filas.push(['Referencia del mandato', sepa.referencia]);
    if (d.titularOtro) filas.push(['Titular de la cuenta', d.titular + ' (no es el alumno/a)']);
  }
  var intro = sepa && sepa.archivo ? 'Ha llegado una nueva ficha de matrícula. Van adjuntos la ficha y el mandato SEPA en PDF.'
    : 'Ha llegado una nueva ficha de matrícula. Va adjunta en PDF.';
  var aviso = sepa && !sepa.firmado
    ? '<p style="padding:10px 14px;background:#FFF1E6;color:#8A3A00;border-radius:8px"><strong>La ficha ha llegado sin la firma del mandato SEPA.</strong> Seguramente el alumno usó una versión antigua de la ficha guardada en su navegador. Pídele que vuelva a rellenar la ficha en formularios.archiff.com/matricula y que firme en el recuadro.</p>'
    : '';
  if (sepa && sepa.firmado && !sepa.archivo) aviso += '<p style="color:#C2410C"><strong>No se ha podido generar el mandato SEPA.</strong> Julieta ha recibido el aviso del error.</p>';
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#111118;font-size:14px;line-height:1.5;max-width:640px">' +
    '<p>' + intro + '</p>' + aviso + tabla(filas) +
    '<p style="margin-top:16px"><a href="' + carpetaUrl + '">Abrir la carpeta del máster</a> · <a href="' + pdfUrl + '">Abrir el PDF en Drive</a>' +
    (sepa && sepa.url ? ' · <a href="' + sepa.url + '">Abrir el mandato SEPA</a>' : '') + '</p></div>';
}

/* =====================================================================
 * Mandato SEPA (orden de domiciliación de adeudo directo SEPA Core)
 * ===================================================================== */
function direccionDeudor(d) {
  return d.titularOtro
    ? [d.titDomicilio, (d.titCodigoPostal + ' ' + d.titPoblacion + ' (' + d.titProvincia + ')').trim(), d.titPais]
    : [d.domicilio, (d.codigoPostal + ' ' + d.poblacion + ' (' + d.provincia + ')').trim(), d.pais];
}

function htmlMandato(d, sepa, fecha) {
  var m = MASTERS[d.formacionCode], dir = direccionDeudor(d);
  var cuota = euros(d.importe) + (d.ultimaCuota && d.ultimaCuota !== d.importe ? ' (última cuota: ' + euros(d.ultimaCuota) + ')' : '');
  var concepto = 'Matrícula ' + m.nombre + ' ' + d.convocatoria + ' – ' + d.numCuotas + ' cuotas de ' + cuota;
  var localidad = d.titularOtro ? d.titPoblacion : d.poblacion;
  var gris = '#5A5A6B', linea = '#C9C9D8';
  function campo(etq, valor, fuerte) {
    return '<tr><td style="padding:5px 10px 5px 0;width:38%;color:' + gris + ';font-size:11px;vertical-align:top">' + esc(etq) + '</td>' +
      '<td style="padding:5px 0;border-bottom:1px solid ' + linea + ';font-size:12px;' + (fuerte ? 'font-weight:bold;' : '') + '">' + esc(valor || '—') + '</td></tr>';
  }
  function bloque(titulo, filas) {
    return '<div style="margin-top:14px;border:1px solid #D6D6F5;border-radius:6px;padding:10px 14px">' +
      '<div style="font-size:11px;font-weight:bold;color:' + AZUL + ';text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">' + esc(titulo) + '</div>' +
      '<table style="width:100%;border-collapse:collapse">' + filas.join('') + '</table></div>';
  }
  function casilla(marcada, txt) {
    return '<span style="display:inline-block;width:11px;height:11px;border:1px solid #111118;text-align:center;line-height:11px;font-size:10px;font-weight:bold;vertical-align:middle">' + (marcada ? 'X' : '&nbsp;') + '</span>' +
      '<span style="font-size:12px;margin:0 18px 0 6px;vertical-align:middle">' + txt + '</span>';
  }
  var firma = '<img src="' + d.sepaFirma + '" alt="Firma" style="max-height:70px;max-width:260px">';
  return '<html><head><meta charset="utf-8"></head><body style="font-family:Arial,Helvetica,sans-serif;color:#111118;margin:26px">' +
    '<div>' + logoHtml(24) + '</div>' +
    '<div style="height:3px;background:' + AZUL + ';margin:12px 0 4px"></div>' +
    '<h1 style="font-size:18px;color:' + AZUL + ';margin:12px 0 0">Orden de domiciliación de adeudo directo SEPA</h1>' +
    bloque('Referencia de la orden de domiciliación', [campo('Referencia', sepa.referencia, true)]) +
    bloque('Datos del acreedor', [
      campo('Identificador del acreedor', ACREEDOR.identificador, true),
      campo('Nombre del acreedor', ACREEDOR.nombre),
      campo('Dirección', ACREEDOR.direccion),
      campo('Código postal - Población - Provincia', ACREEDOR.cpPoblacionProvincia),
      campo('País', ACREEDOR.pais)
    ]) +
    '<p style="font-size:10.5px;line-height:1.45;margin:12px 0 0;text-align:justify">Mediante la firma de esta orden de domiciliación, el deudor autoriza (A) al acreedor a enviar instrucciones a la entidad del deudor para adeudar su cuenta y (B) a la entidad para efectuar los adeudos en su cuenta siguiendo las instrucciones del acreedor. Como parte de sus derechos, el deudor está legitimado al reembolso por su entidad en los términos y condiciones del contrato suscrito con la misma. La solicitud de reembolso deberá efectuarse dentro de las ocho semanas que siguen a la fecha de adeudo en cuenta. Puede obtener información adicional sobre sus derechos en su entidad financiera.</p>' +
    bloque('Datos del deudor', [
      campo('Nombre del deudor (titular de la cuenta)', d.titular, true),
      campo('Dirección del deudor', dir[0]),
      campo('Código postal - Población - Provincia', dir[1]),
      campo('País del deudor', dir[2]),
      campo('Swift BIC', d.bic),
      campo('Número de cuenta - IBAN', ibanBonito(d.iban), true)
    ]) +
    bloque('Datos del pago', [
      '<tr><td style="padding:6px 10px 6px 0;width:38%;color:' + gris + ';font-size:11px">Tipo de pago</td><td style="padding:6px 0">' +
        casilla(true, 'Pago recurrente') + casilla(false, 'Pago único') + '</td></tr>',
      campo('Concepto', concepto),
      campo('Alumno/a', d.nombre + ' ' + d.apellidos)
    ]) +
    '<table style="width:100%;margin-top:16px;border-collapse:collapse"><tr>' +
    '<td style="width:40%;padding-right:18px;vertical-align:top">' +
      '<div style="font-size:11px;color:' + gris + ';margin-bottom:4px">Fecha - Localidad</div>' +
      '<div style="font-size:12px;font-weight:bold;border-bottom:1px solid ' + linea + ';padding:6px 0">' +
      esc(Utilities.formatDate(fecha, ZONA, 'dd/MM/yyyy')) + ' – ' + esc(localidad) + '</div></td>' +
    '<td style="vertical-align:top">' +
      '<div style="font-size:11px;color:' + gris + ';margin-bottom:4px">Firma del deudor</div>' +
      '<div style="height:84px;border:1px solid ' + linea + ';border-radius:6px;padding:6px;text-align:center">' + firma + '</div>' +
      '<div style="font-size:10px;color:' + gris + ';margin-top:3px">' + 'Firmado electrónicamente en la ficha de matrícula el ' + esc(Utilities.formatDate(fecha, ZONA, 'dd/MM/yyyy HH:mm')) + ' (hora peninsular)' + '</div></td>' +
    '</tr></table>' + registroFirmaHtml(d, sepa, gris, linea) +
    '<p style="font-size:9.5px;color:' + gris + ';margin-top:18px;line-height:1.4">TODOS LOS CAMPOS HAN DE SER CUMPLIMENTADOS OBLIGATORIAMENTE. UNA VEZ FIRMADA ESTA ORDEN DE DOMICILIACIÓN DEBE SER ENVIADA AL ACREEDOR PARA SU CUSTODIA.</p>' +
    '<p style="font-size:9.5px;color:#8E8EA3;margin-top:6px">ARCHIFF INTERNATIONAL TECHNOLOGY SL · info@archiff.com · archiff.com</p>' +
    '</body></html>';
}

// Registro de la firma electrónica: datos que ayudan a probar quién firmó, cuándo y desde qué dispositivo.
function registroFirmaHtml(d, sepa, gris, linea) {
  var r = d.sepaRegistro || {};
  function txt(v, max) { return String(v == null ? '' : v).slice(0, max || 120); }
  function hora(iso) { var f = iso ? new Date(iso) : null; return f && !isNaN(f) ? Utilities.formatDate(f, ZONA, 'dd/MM/yyyy HH:mm:ss') + ' (hora peninsular)' : '—'; }
  function fila(etq, valor, mono) {
    return '<tr><td style="padding:2px 10px 2px 0;width:30%;color:' + gris + ';font-size:9.5px;vertical-align:top">' + esc(etq) + '</td>' +
      '<td style="padding:2px 0;font-size:9.5px;word-break:break-all;' + (mono ? 'font-family:Courier New,monospace;' : '') + '">' + esc(valor || '—') + '</td></tr>';
  }
  return '<div style="margin-top:14px;border:1px dashed ' + linea + ';border-radius:6px;padding:8px 12px">' +
    '<div style="font-size:10px;font-weight:bold;color:' + gris + ';text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px">Registro de la firma electrónica</div>' +
    '<table style="width:100%;border-collapse:collapse">' +
    fila('Firmado en el dispositivo', hora(r.firmadoEn)) +
    fila('Recibido por Archiff', hora(sepa.recibido && sepa.recibido.toISOString())) +
    fila('Copia enviada a', d.email) +
    fila('Navegador', txt(r.navegador, 300)) +
    fila('Idioma y zona horaria', [txt(r.idioma, 20), txt(r.zonaHoraria, 60)].filter(String).join(' · ')) +
    fila('Pantalla', txt(r.pantalla, 20) + (r.tactil ? ' · táctil' : '')) +
    fila('Huella SHA-256 del mandato', sepa.huella, true) +
    '</table>' +
    '<div style="font-size:9px;color:' + gris + ';margin-top:4px">La huella se calcula con los datos del mandato y la firma: cualquier cambio posterior en ellos daría una huella distinta.</div></div>';
}

/* =====================================================================
 * Comprobación manual (ejecutar desde el editor; no envía nada)
 * ===================================================================== */
function comprobarConfiguracion() {
  var props = PropertiesService.getScriptProperties();
  ['SECRET', 'HUBSPOT_TOKEN', 'CARPETA_ID', 'AVISO_ERRORES'].forEach(function (k) {
    console.log(k + ': ' + (props.getProperty(k) ? 'OK' : 'FALTA'));
  });
  console.log('Cuenta que ejecuta: ' + Session.getEffectiveUser().getEmail());
  var raiz = carpetaRaiz();
  console.log('Acceso a "' + raiz.getName() + '": OK');
  Object.keys(MASTERS).forEach(function (code) {
    MASTERS[code].convs.forEach(function (conv) {
      var n = nombreCarpeta(code, conv);
      console.log((raiz.getFoldersByName(n).hasNext() ? 'EXISTE   ' : 'se creará ') + n);
    });
  });
  Object.keys(MASTERS).forEach(function (code) {
    MASTERS[code].convs.forEach(function (conv) {
      var ed = SEPA_REF[code] && SEPA_REF[code].ediciones[conv];
      console.log('Mandato SEPA ' + nombreCarpeta(code, conv) + ': ' + (ed ? 'OK (ARCHIFF-' + SEPA_REF[code].codigo + '-' + ed + '-NN)' : 'FALTA la edición'));
    });
  });
  hubspot('get', '/crm/v3/objects/contacts?limit=1');
  hubspot('get', '/crm/v3/properties/contacts/matricula_sepa_pdf');
  console.log('HubSpot (incluidas las propiedades SEPA): OK');
  console.log('Cuota de correos restante hoy: ' + MailApp.getRemainingDailyQuota());
}
