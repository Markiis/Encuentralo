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

- Gestión de documentos: añadir, editar, descargar y eliminar archivos.
- Categorías personalizables, etiquetas, favoritos y documentos recientes.
- Búsqueda instantánea por metadatos, filtros y ordenación.
- Compatibilidad con 33 extensiones de archivo.
- Vista previa de PDF, imágenes, texto y multimedia compatible con el navegador.
- Carruseles de documentos recientes y navegación entre vistas previas.
- Estadísticas de almacenamiento y recordatorios de copias de seguridad.
- Exportación y restauración ZIP, copias cifradas ECL e importación de copias JSON anteriores.
- Diseño responsive, modo claro, oscuro y automático.
- PWA instalable con funcionamiento sin conexión tras la primera carga completa.

## Tecnologías

| Tecnología                        | Uso                                         |
| --------------------------------- | ------------------------------------------- |
| HTML5, CSS3 y JavaScript          | Interfaz y lógica mediante módulos ES       |
| IndexedDB                         | Persistencia de archivos y metadatos        |
| Service Worker y Web App Manifest | Instalación y disponibilidad offline        |
| Web Crypto API                    | Cifrado de copias de seguridad              |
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
├── index.html
├── manifest.json
├── sw.js
└── package.json
```

## Rendimiento y accesibilidad

Resultados de las auditorías Lighthouse en producción, comunicados por el autor el 13 de diciembre de 2026:

| Indicador      | Escritorio |   Móvil |
| -------------- | ---------: | ------: |
| Performance    |    100/100 | 100/100 |
| Accessibility  |    100/100 | 100/100 |
| Best Practices |    100/100 | 100/100 |
| SEO            |    100/100 | 100/100 |

La compilación optimiza CSS y JavaScript, utiliza fuentes WOFF2 locales y genera una revisión automática de la caché. Los resultados de Lighthouse corresponden a las pruebas realizadas y pueden variar según el entorno; no constituyen una certificación de accesibilidad.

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
npm audit
```

### Compilación de producción

```bash
npm run build
npx http-server dist -p 5500 -c-1
```

Detener previamente el servidor de desarrollo si está utilizando el mismo puerto. La compilación genera `dist/`. Durante el desarrollo puede ser necesario desregistrar el Service Worker desde DevTools para evitar recursos antiguos en caché, sin borrar los datos del sitio.

## Despliegue continuo

GitHub Actions ejecuta las comprobaciones de formato, JavaScript y CSS, instala las dependencias y compila el proyecto cuando se actualiza la rama `main`. Si las comprobaciones y la compilación son correctas, publica `dist/` en GitHub Pages.

## Limitaciones

- No hay sincronización entre dispositivos ni almacenamiento remoto.
- La búsqueda se basa en metadatos; no incluye OCR ni indexación integral del contenido de los archivos.
- No todos los formatos admitidos disponen de vista previa. La reproducción multimedia depende del navegador.
- La capacidad de almacenamiento depende del navegador y del dispositivo.
- Cambiar de origen requiere trasladar los documentos mediante una copia de seguridad.
- La validación de archivos no sustituye a un antivirus.

## Licencia

La licencia del código propio está pendiente de definición. Las bibliotecas y fuentes de terceros conservan sus respectivas licencias, incluidas en `assets/`.
