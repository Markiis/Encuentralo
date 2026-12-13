# Encuéntralo

Gestor de documentos personales local, desarrollado con HTML, CSS y JavaScript. Proyecto de portfolio sin servidor de aplicación ni servicios de pago.

## Funcionalidades

- Organización por categorías y etiquetas, búsqueda de metadatos, filtros y favoritos.
- Vista previa de PDF, imágenes, texto y multimedia compatible con el navegador.
- IndexedDB para documentos y metadatos; copias ZIP y copias cifradas ECL mediante AES-GCM.
- PWA instalable y recursos disponibles sin conexión tras la primera carga completa.

## Desarrollo

Requiere Node.js compatible con las dependencias y un navegador moderno. Ejecutar `npm ci`, abrir la carpeta con VS Code y usar `npx http-server -p 5500 -c-1` en localhost. No abrir index.html mediante file://.

`npm run format:check`, `npm run lint`, `npm run lint:css` y `npm audit` comprueban el proyecto. Las bibliotecas de ejecución se incluyen localmente con sus licencias.

## Publicación

Instalar las herramientas de compilación con `npm install --save-dev --save-exact esbuild wawoff2` si aún no están en package.json. Ejecutar `npm run build` para generar dist/ con CSS y JavaScript minificados, fuente WOFF2 local y revisión automática del Service Worker. Probar con `npx http-server dist -p 5500 -c-1`. Publicar únicamente el contenido de dist/ mediante GitHub Pages (por ejemplo, con GitHub Actions). Las rutas son relativas. No subir documentos personales ni copias de seguridad. Durante desarrollo, desregistrar el service worker desde DevTools si se necesita ver cambios inmediatamente.

## Privacidad y límites

Los documentos se guardan en el origen del navegador, no en el servidor. No hay sincronización entre dispositivos. Cambiar de origen (por ejemplo, de localhost a GitHub Pages) requiere exportar e importar una copia. Borrar datos del sitio puede eliminar documentos. IndexedDB y ZIP normales no están cifrados por la aplicación. Las copias ECL requieren su contraseña original; no existe recuperación. Las firmas binarias no son un antivirus. La búsqueda no realiza OCR ni indexación del contenido de todos los archivos.

## Validación antes de publicar

- Probar instalación y recarga offline después de completar la caché.
- Probar PDF, audio, vídeo, búsqueda, edición, categorías y favoritos offline.
- Exportar y restaurar ZIP y ECL con datos de prueba; comprobar contraseña incorrecta y archivo manipulado.
- Probar actualización con una nueva revisión de sw.js, sin operaciones abiertas.
- Revisar consola, accesibilidad por teclado, móvil, tablet y modo oscuro.
- Verificar que la caché contiene solo recursos estáticos y que no se envían documentos a la red.

Versión objetivo: 1.0.0. Publicación pendiente de validación.
