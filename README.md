# Calculadora de Precios

**Futurix Labs**

Aplicación web instalable (PWA) para sacar el precio de venta de los productos del supermercado a partir de la factura del proveedor.

## Qué hace

- Calcula el costo por unidad y el precio de venta con el margen elegido (10 %, 13 %, 15 %, 16 %, 20 %, 25 % u otro).
- Redondea hacia arriba a $50 o $100, o deja el precio exacto.
- Muestra la operación paso a paso para comprobarla.
- Detecta errores de digitación y valores sospechosos.
- Recuerda el último costo de cada producto y avisa si el proveedor subió el precio.
- Calcula precio por paquete y compara con el precio actual en góndola.
- Apartado "Cambio de precio": compara el costo anterior con el nuevo y dice cuánto subir o bajar el precio de venta. Si se escribe el precio de venta actual, mantiene la ganancia que ya tenía ese producto.
- Funciona sin internet y se instala en celular o PC.

## Fórmula

```
precio = costo por unidad ÷ (1 − ganancia)
```

Ejemplo: costo $6.234,10 con 16 % → 6.234,10 ÷ 0,84 = $7.421,55 → redondeado $7.450.

El negocio no es responsable de IVA: el IVA pagado en la factura forma parte del costo.

## Estructura

```
index.html            Estructura de la página
styles.css            Estilos
app.js                Lógica de la aplicación
sw.js                 Service worker (modo sin internet)
manifest.webmanifest  Datos para instalar la app
icon-*.png            Íconos
```

## Tecnología

HTML5, CSS3 y JavaScript (ES2020), sin dependencias ni paso de compilación. Publicada con GitHub Pages.

## Publicar una actualización

1. Reemplace los archivos modificados en el repositorio.
2. Cambie `VERSION` en `sw.js` (por ejemplo `precios-v6`) para que los dispositivos descarguen la versión nueva.

## Licencia

© 2026 Futurix Labs. Todos los derechos reservados. Ver el archivo [LICENSE](LICENSE). Prohibida su copia, modificación o distribución sin autorización.
