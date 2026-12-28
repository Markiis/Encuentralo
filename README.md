<div align="center">
  <img src="assets/icons/brand.svg" width="80" alt="Logotipo de Encuéntralo">
  <h1>Encuéntralo</h1>
  <p>Todos tus documentos, en un solo lugar.</p>
  <p>Gestor de documentos personales local, gratuito e instalable.</p>
  <a href="https://markiis.github.io/Encuentralo/"><strong>Probar la aplicación</strong></a>
  <br><br>
  <img src="https://github.com/Markiis/Encuentralo/actions/workflows/deploy.yml/badge.svg" alt="Estado del despliegue">
  <img src="https://img.shields.io/badge/PWA-Offline-5046e4" alt="PWA offline">
  <img src="https://img.shields.io/badge/JavaScript-ES_modules-F7DF1E" alt="JavaScript ES modules">
</div>

## Sobre el proyecto

Encuéntralo nace para reducir el tiempo que dedicamos a buscar facturas, garantías, contratos y otros documentos importantes. Permite guardarlos, organizarlos y recuperarlos desde una interfaz sencilla, sin cuentas de usuario ni servidor de aplicación.

Es un proyecto de portfolio centrado en el desarrollo web, la persistencia local, la experiencia de usuario, el rendimiento y la automatización del despliegue.

## Capturas

### Escritorio

![Panel principal en modo claro](docs/screenshots/desktop-light.webp)

![Panel principal en modo oscuro](docs/screenshots/desktop-dark.webp)

### Móvil

<div align="center">
  <img src="docs/screenshots/mobile-light.webp" width="270" alt="Vista móvil en modo claro">
  <img src="docs/screenshots/mobile-dark.webp" width="270" alt="Vista móvil en modo oscuro">
</div>

## Funcionalidades

**Guardar y organizar**

- Alta de varios archivos a la vez, con selector o arrastrándolos a la ventana.
- Categorías personalizables, etiquetas, favoritos y documentos recientes.
- Selección múltiple para mover, descargar en ZIP o eliminar.
- Papelera de 30 días con opción de deshacer.

**Encontrar**

- Búsqueda en nombre, etiquetas y descripción, y también **dentro de PDF, Word, Excel, PowerPoint, OpenDocument y archivos de texto o datos**.
- **Lectura de fotos y documentos escaneados (OCR en español)**, hecha en tu dispositivo: nada se envía fuera.
- Filtros, ordenación y atajo `Ctrl + K`.
- Vista de lista o cuadrícula con miniaturas de PDF e imágenes.
- Vista previa de PDF, imágenes, texto y multimedia, con panel de detalles.

**No olvidar**

- Fecha de vencimiento opcional para garantías, seguros o contratos.
- Sección de vencimientos y exportación al calendario (`.ics`).
- Recordatorio de copia de seguridad.

**Proteger**

- Exportación y restauración ZIP, copias cifradas ECL e importación de copias JSON anteriores.
- Estadísticas de almacenamiento y solicitud de almacenamiento persistente al guardar.
- Aviso si se intenta sobrescribir un documento modificado en otra pestaña.

**Usar donde sea**

- 33 extensiones de archivo admitidas.
- Diseño adaptable con barra inferior en móvil.
- Modo claro, oscuro y automático.
- PWA instalable que funciona sin conexión tras la primera carga completa.

## Actualizar desde la versión 1

Los documentos y las copias de seguridad existentes siguen siendo válidos; no hay que hacer nada. El texto y las miniaturas se preparan en segundo plano la primera vez que se abre la aplicación.

## Tecnologías

| Tecnología                        | Uso                                         |
| --------------------------------- | ------------------------------------------- |
| HTML5, CSS3 y JavaScript          | Interfaz y lógica mediante módulos ES       |
| IndexedDB                         | Persistencia de archivos y metadatos        |
| Service Worker y Web App Manifest | Instalación y disponibilidad offline        |
| Web Crypto API                    | Cifrado de copias de seguridad              |
| Tesseract.js                      | OCR local en español                        |
| PDF.js y zip.js                   | Visualización PDF y gestión de archivos ZIP |
| Node.js, esbuild y wawoff2        | Compilación y optimización                  |
| Prettier, ESLint y Stylelint      | Formato y calidad del código                |
| GitHub Actions y GitHub Pages     | Integración y despliegue continuo           |

## Arquitectura

La aplicación se ejecuta en el navegador. Los recursos de ejecución se sirven desde el propio alojamiento y los documentos se almacenan localmente.

```text
Encuentralo/
├── .github/workflows/  # Automatización del despliegue
├── assets/             # Iconos, fuentes y bibliotecas locales
├── css/                # Estilos modulares
├── docs/screenshots/   # Capturas de la aplicación
├── js/                 # Lógica de la aplicación
│   ├── core/           # Infraestructura y navegación
│   ├── features/       # Funcionalidades
│   └── utils/          # Utilidades compartidas
├── scripts/            # Compilación
├── tests/              # Pruebas automatizadas
├── index.html
├── manifest.json
├── sw.js
└── package.json
```

## Rendimiento y accesibilidad

La compilación agrupa y minifica CSS y JavaScript, utiliza una fuente WOFF2 local y genera una revisión automática de la caché. La interfaz se puede manejar con teclado, respeta la preferencia de movimiento reducido y cuida el contraste en ambos temas. No constituye una certificación de accesibilidad.

## Privacidad y seguridad

- Los documentos permanecen en IndexedDB, dentro del origen del navegador; no se envían a un servidor de aplicación.
- Las copias ECL utilizan AES-256-GCM y derivación de clave PBKDF2-SHA256.
- La aplicación incorpora una política de seguridad de contenido (CSP) y validación de archivos.
- IndexedDB y las copias ZIP normales no están cifrados por la aplicación.
- Borrar los datos del sitio puede eliminar los documentos. Se recomienda realizar copias periódicas.
- No existe recuperación de la contraseña de las copias cifradas.

## Desarrollo local

Requisitos: Node.js 22, npm y un navegador moderno.

```bash
git clone https://github.com/Markiis/Encuentralo.git
cd Encuentralo
npm ci
npx http-server -p 5500 -c-1
```

Abrir `http://localhost:5500` en el navegador. No abrir `index.html` mediante `file://`.

### Comprobaciones de calidad

```bash
npm run format:check
npm run lint
npm run lint:css
npm test
npm audit
```

### Compilación de producción

```bash
npm run build
npx http-server dist -p 5500 -c-1
```

Detener previamente el servidor de desarrollo si está utilizando el mismo puerto. La compilación genera `dist/`. Durante el desarrollo puede ser necesario desregistrar el Service Worker desde DevTools para evitar recursos antiguos en caché, sin borrar los datos del sitio.

## Despliegue continuo

GitHub Actions instala las dependencias, comprueba formato, JavaScript y CSS, ejecuta las pruebas y compila el proyecto cuando se actualiza la rama `main`. Si todo es correcto, publica `dist/` en GitHub Pages.

## Limitaciones

- No hay sincronización entre dispositivos ni almacenamiento remoto.
- El OCR reconoce español impreso; la letra manuscrita, las fotos torcidas o borrosas y otros idiomas pueden leerse mal o no leerse. En PDF escaneados lee hasta 10 páginas.
- La primera vez que hace falta, el OCR descarga unos 6 MB; hasta entonces no está disponible sin conexión.
- No se busca dentro de los formatos antiguos de Office (`.doc`, `.xls`, `.ppt`) ni en `.rtf`. En Excel se busca el texto de las celdas, no los números.
- La copia ZIP admite hasta 2 GiB y la cifrada hasta 512 MiB; las copias muy grandes necesitan un equipo con memoria y espacio suficientes.
- En PDF se indexan las primeras 200 páginas (hasta 200 000 caracteres); los de más de 40 MB no se analizan.
- La papelera no se incluye en las copias de seguridad.
- No todos los formatos admitidos disponen de vista previa. La reproducción multimedia depende del navegador.
- La capacidad de almacenamiento depende del navegador y del dispositivo.
- Cambiar de origen requiere trasladar los documentos mediante una copia de seguridad.
- La validación de archivos no sustituye a un antivirus.

## Licencia

[MIT](LICENSE) © 2026 Marcos López Vela. Las bibliotecas y fuentes de terceros conservan sus respectivas licencias, incluidas en `assets/`.
