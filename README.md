# LUXEGO - Sitio de alquiler de carros

Repositorio del sitio LUXEGO (Node.js + Express + EJS). Contiene la app, vistas y activos estáticos.

Cómo ejecutar localmente

1. Instalar dependencias:

```powershell
npm install
```

2. Iniciar servidor:

```powershell
node server.js
```

Notas importantes
- Añade un archivo `.env` con variables sensibles si las usas (por ejemplo, `SESSION_SECRET`, credenciales S3, etc.).
- La carpeta `uploads/` se excluye en `.gitignore` porque contiene imágenes subidas en tiempo de ejecución.

Despliegue
- Recomendado: Render/Fly/Railway para despliegue rápido.
- Para producción considera migrar de SQLite a Postgres y mover uploads a S3.
# LUXEGO - Sitio de alquiler de carros (ejemplo)

Proyecto mínimo con panel de administración para subir vehículos y vistas públicas para clientes.

Requisitos
- Node.js 14+

Instalación y ejecución (PowerShell en Windows):

```powershell
cd "c:\Users\TRABAJO\Desktop\PAGINA WEB LUXEGO"
npm install
node db/init_db.js
npm start
```

Rutas principales:
- / : inicio
- /vehicles : lista de vehículos
- /vehicle/:id : detalle de vehículo
- /locations : dónde estamos (mapa embed)
- /admin/login : panel admin
- /admin/dashboard : dashboard (subir vehículo)

Credenciales por defecto (cambiar inmediatamente):
- usuario: admin
- contraseña: admin123

Siguientes mejoras recomendadas:
- Usar HTTPS y almacenar contraseñas con bcrypt y políticas de cambio
- Validación de inputs del lado servidor
- Paginación y filtros en la lista de vehículos
- Subir imágenes a un almacenamiento en la nube (S3, Cloudinary)

