const path = require('path');
const fs = require('fs');
const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const multer = require('multer');
const bcrypt = require('bcrypt');
const csrf = require('csurf');
const { body, validationResult } = require('express-validator');
const db = require('./models/db.js');

const app = express();
const PORT = process.env.PORT || 3000;

// View engine
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(session({
  secret: 'luxego-secret-please-change',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // set to true in production with HTTPS
    httpOnly: true,
    sameSite: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// CSRF protection (use per-route)
const csrfProtection = csrf();

// Multer for uploads
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, uploadDir); },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const name = Date.now() + '-' + Math.round(Math.random() * 1E9) + ext;
    cb(null, name);
  }
});
const upload = multer({ storage });

// Helpers
// password helpers (bcrypt)
async function hashPassword(password) {
  const saltRounds = 10;
  return await bcrypt.hash(password, saltRounds);
}

async function comparePassword(password, hash) {
  return await bcrypt.compare(password, hash);
}

// Helpers for uploads stored as public paths like '/uploads/filename'
function publicToFsPath(publicPath) {
  if (!publicPath) return null;
  // remove leading slashes to make it relative to project root
  const rel = publicPath.replace(/^\/+/, '');
  return path.join(__dirname, rel);
}

function parseImagesField(row) {
  if (!row) return [];
  if (row.images) {
    try { return JSON.parse(row.images); } catch (e) { return [] }
  }
  if (row.imagePath) return [row.imagePath];
  return [];
}

// Default catalog of common makes/models for Colombian market.
// This is a curated list to populate admin selects when DB has limited data.
const DEFAULT_CATALOG = {
  'Chevrolet': ['Spark', 'Beat', 'Aveo', 'Onix', 'Sail', 'Corsa', 'Tracker', 'Trax', 'Equinox', 'Traverse', 'Captiva', 'N300', 'N300 Max', 'N400'],
  'Renault': ['Twingo', 'Kwid', 'Logan', 'Sandero', 'Stepway', 'Duster', 'Koleos', 'Fluence', 'Captur'],
  'Nissan': ['March', 'Versa', 'Tiida', 'Sentra', 'NP300', 'Frontier', 'X-Trail', 'Kicks', 'Note', 'Pathfinder'],
  'Toyota': ['Corolla', 'Corolla Cross', 'Yaris', 'Etios', 'Hilux', 'Hiace', 'RAV4', 'Prado', 'Fortuner', 'Land Cruiser', 'TXL'],
  'Mazda': ['Mazda2', 'Mazda3', 'Mazda6', 'CX-3', 'CX-30', 'CX-5', 'CX-9'],
  'Kia': ['Picanto', 'Morning', 'Rio', 'Forte', 'Cerato', 'Sportage', 'Sorento', 'Seltos'],
  'Hyundai': ['i10', 'Grand i10', 'Accent', 'HB20', 'Tucson', 'Kona', 'Santa Fe', 'Creta'],
  'Ford': ['Ka', 'Fiesta', 'Focus', 'EcoSport', 'Escape', 'Ranger', 'Transit', 'Mustang'],
  'Volkswagen': ['Gol', 'Polo', 'Vento', 'Jetta', 'Golf', 'Tiguan', 'Amarok', 'Passat'],
  'Honda': ['Fit', 'Jazz', 'Civic', 'City', 'CR-V', 'HR-V', 'Pilot'],
  'Mitsubishi': ['L200', 'Lancer', 'Outlander', 'Montero', 'ASX', 'Pajero'],
  'Suzuki': ['Alto', 'Swift', 'Baleno', 'Vitara', 'S-Cross'],
  'Peugeot': ['108', '208', '2008', '3008', '308', '408', 'Partner'],
  'Fiat': ['Uno', 'Punto', 'Cronos', 'Toro', '500'],
  'BMW': ['118i', '120i', '125', '128', '218i', '220i', '320i', '330i', 'X1', 'X3', 'X5', 'i3', 'i8'],
  'Mercedes-Benz': [
    'A-Class', 'A 180', 'A 200', 'A 250',
    'B-Class',
    'C-Class', 'C 180', 'C 200', 'C 300',
    'CLA', 'CLA 180', 'CLA 200',
    'CLS',
    'E-Class', 'E 200', 'E 220', 'E 300',
    'S-Class',
    'GLA', 'GLC', 'GLB 200', 'GLE', 'GLS', 'G-Class',
    'Vito', 'V-Class', 'Sprinter'
  ],
  'Audi': [
    'A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8',
    'Q2', 'Q3', 'Q5', 'Q7', 'Q8',
    'TT', 'R8', 'e-tron'
  ],
  'Subaru': ['Impreza', 'XV', 'Forester', 'Outback', 'BRZ'],
  'Citroën': ['C1', 'C3', 'C4 Cactus', 'C3 Aircross', 'C-Elysée'],
  'JAC': ['S2', 'S3', 'S5'],
  'BYD': ['F0', 'S2', 'T3', 'T5', 'Tang', 'Atto 3'],
  'Great Wall': ['Wingle', 'Haval H6', 'Haval H2', 'M4'],
  'Chery': ['Tigo', 'QQ', 'Arrizo', 'Tiggo 2', 'Tiggo 4'],
  'Volvo': ['S60', 'S90', 'V40', 'V60', 'V90', 'XC40', 'XC60', 'XC90', 'XC70', 'C40'],
};

function mergeWithDefaultCatalog(makeModelsPlain){
  const merged = Object.assign({}, makeModelsPlain || {});
  Object.keys(DEFAULT_CATALOG).forEach(mk => {
    merged[mk] = Array.from(new Set([].concat(merged[mk] || [], DEFAULT_CATALOG[mk]))).sort();
  });
  return merged;
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  return res.redirect('/admin/login');
}

// Determine which logo to use (prefer PNG uploaded by user)
const publicImages = path.join(__dirname, 'public', 'images');
const logoPng = path.join(publicImages, 'logo.png');
const logoSvg = path.join(publicImages, 'logo.svg');
if (fs.existsSync(logoPng)) app.locals.logoPath = '/images/logo.png';
else if (fs.existsSync(logoSvg)) app.locals.logoPath = '/images/logo.svg';
else app.locals.logoPath = '/images/logo.svg';

// Contact defaults used in templates (can be changed later)
app.locals.contact = {
  whatsapp: '573234329441', // +57 323 432 9441 (international format, no plus)
  instagram: 'luxego.rentcar',
  // Set a default contact email for admin links; change to real Gmail if you want compose to go there
  email: 'luxego.rentcar@gmail.com'
};

// Routes
app.get('/', (req, res) => {
  db.all('SELECT * FROM vehicles ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).send('Error db');
    const mapped = (rows || []).map(r => ({ ...r, images: parseImagesField(r) }));
    res.render('index', { title: 'LUXEGO - Alquiler de carros', vehicles: mapped });
  });
});

app.get('/vehicles', (req, res) => {
  const makeFilter = req.query.make && String(req.query.make).trim();
  if (makeFilter) {
    db.all('SELECT * FROM vehicles WHERE make = ? ORDER BY id DESC', [makeFilter], (err, rows) => {
      if (err) return res.status(500).send('Error db');
      const mapped = (rows || []).map(r => ({ ...r, images: parseImagesField(r) }));
      // pass the make to the template so we can style brand-specific views
      return res.render('vehicles', { vehicles: mapped, make: makeFilter });
    });
  } else {
    db.all('SELECT * FROM vehicles ORDER BY id DESC', [], (err, rows) => {
      if (err) return res.status(500).send('Error db');
      const mapped = (rows || []).map(r => ({ ...r, images: parseImagesField(r) }));
      return res.render('vehicles', { vehicles: mapped, make: null });
    });
  }
});

app.get('/locations', (req, res) => {
  // Mostrar únicamente la ubicación solicitada: Unidad Bosque Alto
  const locations = [
    {
      name: 'Unidad Bosque Alto - Cl 27B #61-75, Bello, Antioquia',
      // Coordenadas aproximadas para la dirección proporcionada
      lat: 6.3335,
      lng: -75.5588,
      address: 'Cl 27B #61-75, Bello, Antioquia, Colombia'
    }
  ];
  // Pasamos la lista (única) y centramos el mapa en ella
  res.render('locations', { locations, center: { lat: locations[0].lat, lng: locations[0].lng } });
});

// Admin
// Login (GET) must provide CSRF token
app.get('/admin/login', csrfProtection, (req, res) => {
  // Debug logging to help diagnose CSRF issues (remove in production)
  try {
    console.log('[DEBUG] GET /admin/login - sessionID=', req.sessionID, 'cookies=', req.headers.cookie);
    const token = req.csrfToken();
    console.log('[DEBUG] CSRF token generated for session:', token);
    res.render('admin/login', { error: null, csrfToken: token });
  } catch (e) {
    console.error('[DEBUG] Error generating CSRF token', e);
    res.render('admin/login', { error: null, csrfToken: null });
  }
});

app.post('/admin/login', csrfProtection, async (req, res) => {
  const { username, password } = req.body;
  db.get('SELECT * FROM admins WHERE username = ?', [username], async (err, row) => {
    if (err) return res.render('admin/login', { error: 'Error de base de datos', csrfToken: req.csrfToken() });
    if (!row) return res.render('admin/login', { error: 'Credenciales inválidas', csrfToken: req.csrfToken() });
    try {
      const ok = await comparePassword(password || '', row.password);
      if (!ok) return res.render('admin/login', { error: 'Credenciales inválidas', csrfToken: req.csrfToken() });
      req.session.admin = { id: row.id, username: row.username };
      res.redirect('/admin/dashboard');
    } catch (e) {
      return res.render('admin/login', { error: 'Error interno', csrfToken: req.csrfToken() });
    }
  });
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.get('/admin/dashboard', requireAdmin, csrfProtection, (req, res) => {
  db.all('SELECT * FROM vehicles ORDER BY id DESC', [], (err, rows) => {
    if (err) return res.status(500).send('Error db');
    const mapped = (rows || []).map(r => ({ ...r, images: parseImagesField(r) }));
    // build makes/models map from existing vehicles
    db.all('SELECT DISTINCT make, model FROM vehicles', [], (merr, mrows) => {
      const makeModels = {};
      (mrows || []).forEach(r => {
        const mk = r.make || 'Otros';
        const md = r.model || '';
        makeModels[mk] = makeModels[mk] || new Set();
        if (md) makeModels[mk].add(md);
      });
  const makeModelsPlain = {};
  Object.keys(makeModels).forEach(k => makeModelsPlain[k] = Array.from(makeModels[k]).sort());
  // merge with default catalog to ensure comprehensive lists for Colombian market
  const mergedMakeModels = mergeWithDefaultCatalog(makeModelsPlain);
  const makes = Object.keys(mergedMakeModels).sort();
      // years range
      const years = [];
      for (let y = 2012; y <= 2028; y++) years.push(y);
      const contactEmail = (app && app.locals && app.locals.contact && app.locals.contact.email) ? app.locals.contact.email : 'luxego.rentcar@gmail.com';
      const gmailCompose = `https://mail.google.com/mail/?view=cm&fs=1&to=${contactEmail}`;
  res.render('admin/dashboard', { vehicles: mapped, admin: req.session.admin, error: null, csrfToken: req.csrfToken(), gmailCompose, makes, makeModels: mergedMakeModels, years });
    });
  });
});

app.post('/admin/vehicle/add', requireAdmin, upload.array('images', 8), csrfProtection,
  body('make').notEmpty().trim().escape(),
  body('model').notEmpty().trim().escape(),
  body('year').isInt({ min: 1900, max: 2100 }),
  body('price').isInt({ min: 0 }),
  body('vehicle_type').isIn(['SUV', 'AUTOMOVIL', 'CAMIONETA']),
  body('engine').notEmpty().trim().escape(),
  body('fuel_type').isIn(['GASOLINA', 'GASOLINA_EXTRA', 'DIESEL', 'HIBRIDO', 'ELECTRICO']),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        // gather makes/models/years to re-render form with selects
        db.all('SELECT DISTINCT make, model FROM vehicles', [], (merr, mrows) => {
          const makeModels = {};
          (mrows || []).forEach(r => {
            const mk = r.make || 'Otros';
            const md = r.model || '';
            makeModels[mk] = makeModels[mk] || new Set();
            if (md) makeModels[mk].add(md);
          });
          const makeModelsPlain = {};
          Object.keys(makeModels).forEach(k => makeModelsPlain[k] = Array.from(makeModels[k]).sort());
          const mergedMakeModels = mergeWithDefaultCatalog(makeModelsPlain);
          const makes = Object.keys(mergedMakeModels).sort();
          const years = [];
          for (let y = 2012; y <= 2028; y++) years.push(y);
          const contactEmail = (app && app.locals && app.locals.contact && app.locals.contact.email) ? app.locals.contact.email : 'luxego.rentcar@gmail.com';
          const gmailCompose = `https://mail.google.com/mail/?view=cm&fs=1&to=${contactEmail}`;
          return res.status(400).render('admin/dashboard', { vehicles: [], admin: req.session.admin, error: 'Entrada inválida', csrfToken: req.csrfToken(), gmailCompose, makes, makeModels: mergedMakeModels, years });
        });
    }
    const { make, model, year, price, description, vehicle_type, engine, fuel_type } = req.body;
    // build images array from uploaded files (public paths)
    let images = [];
    if (req.files && req.files.length) images = req.files.map(f => '/uploads/' + f.filename);
    // store images as JSON text in `images` column (migration may be needed)
    db.run(
      'INSERT INTO vehicles (make, model, year, price, description, imagePath, images, vehicle_type, engine, fuel_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [make, model, year, price, description, images.length ? images[0] : null, JSON.stringify(images), vehicle_type, engine, fuel_type],
      function (err) {
        if (err) return res.status(500).send('Error al guardar');
        res.redirect('/admin/dashboard');
      }
    );
  }
);

// Edit vehicle form
app.get('/admin/vehicle/edit/:id', requireAdmin, csrfProtection, (req, res) => {
  db.get('SELECT * FROM vehicles WHERE id = ?', [req.params.id], (err, row) => {
    if (err || !row) return res.redirect('/admin/dashboard');
    row.images = parseImagesField(row);
    // also fetch available makes/models and years for selects
    db.all('SELECT DISTINCT make, model FROM vehicles', [], (merr, mrows) => {
      const makeModels = {};
      (mrows || []).forEach(r => {
        const mk = r.make || 'Otros';
        const md = r.model || '';
        makeModels[mk] = makeModels[mk] || new Set();
        if (md) makeModels[mk].add(md);
      });
  const makeModelsPlain = {};
  Object.keys(makeModels).forEach(k => makeModelsPlain[k] = Array.from(makeModels[k]).sort());
  const mergedMakeModels = mergeWithDefaultCatalog(makeModelsPlain);
  const makes = Object.keys(mergedMakeModels).sort();
  const years = [];
      for (let y = 2012; y <= 2028; y++) years.push(y);
  res.render('admin/edit', { vehicle: row, error: null, csrfToken: req.csrfToken(), makes, makeModels: mergedMakeModels, years });
    });
  });
});

// Update vehicle
app.post('/admin/vehicle/edit/:id', requireAdmin, upload.array('images', 8), csrfProtection,
  body('make').notEmpty().trim().escape(),
  body('model').notEmpty().trim().escape(),
  body('year').isInt({ min: 1900, max: 2100 }),
  body('price').isInt({ min: 0 }),
  body('vehicle_type').isIn(['SUV', 'AUTOMOVIL', 'CAMIONETA']),
  body('engine').notEmpty().trim().escape(),
  body('fuel_type').isIn(['GASOLINA', 'GASOLINA_EXTRA', 'DIESEL', 'HIBRIDO', 'ELECTRICO']),
  (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        // re-fetch makes/models/years for form rendering
        db.all('SELECT DISTINCT make, model FROM vehicles', [], (merr, mrows) => {
          const makeModels = {};
          (mrows || []).forEach(r => {
            const mk = r.make || 'Otros';
            const md = r.model || '';
            makeModels[mk] = makeModels[mk] || new Set();
            if (md) makeModels[mk].add(md);
          });
          const makeModelsPlain = {};
          Object.keys(makeModels).forEach(k => makeModelsPlain[k] = Array.from(makeModels[k]).sort());
          const mergedMakeModels = mergeWithDefaultCatalog(makeModelsPlain);
          const makes = Object.keys(mergedMakeModels).sort();
          const years = [];
          for (let y = 2012; y <= 2028; y++) years.push(y);
          return res.status(400).render('admin/edit', { vehicle: req.body, error: 'Entrada inválida', csrfToken: req.csrfToken(), makes, makeModels: mergedMakeModels, years });
        });
    }
  const id = req.params.id;
  const { make, model, year, price, description, vehicle_type, engine, fuel_type } = req.body;
  db.get('SELECT * FROM vehicles WHERE id = ?', [id], (err, old) => {
    if (err || !old) return res.redirect('/admin/dashboard');
    // build existing images array (from images column or old imagePath)
    let existing = parseImagesField(old);
    // If client provided an explicit order (images_order[]), respect it
    // req.body['images_order[]'] may come as array or string; some libs strip [] -> images_order
    let providedOrder = req.body['images_order[]'] || req.body.images_order;
    if (providedOrder) {
      // normalize to array
      if (!Array.isArray(providedOrder)) providedOrder = [providedOrder];
      // keep only those that exist currently (safety) and in given order
      const keep = providedOrder.filter(p => existing.indexOf(p) !== -1);
      // if keep is non-empty, use it as the base existing order
      if (keep && keep.length) existing = keep;
    }
    // if new files uploaded, append them; do not auto-delete existing unless explicitly requested
    if (req.files && req.files.length) {
      const newImgs = req.files.map(f => '/uploads/' + f.filename);
      // append new images after existing
      existing = existing.concat(newImgs);
    }
    // ensure first image is stored in imagePath for backwards compatibility
    const imagePath = existing.length ? existing[0] : null;
    db.run(
      'UPDATE vehicles SET make = ?, model = ?, year = ?, price = ?, description = ?, imagePath = ?, images = ?, vehicle_type = ?, engine = ?, fuel_type = ? WHERE id = ?',
      [make, model, year, price, description, imagePath, JSON.stringify(existing), vehicle_type, engine, fuel_type, id],
      function (uerr) {
        if (uerr) return res.status(500).send('Error al actualizar');
        res.redirect('/admin/dashboard');
      }
    );
  });
});

  // Delete single image for a vehicle (protected)
  app.post('/admin/vehicle/:id/image/delete', requireAdmin, csrfProtection, 
    body('image').notEmpty(),
    (req, res) => {
      const errors = validationResult(req);
      const id = req.params.id;
      if (!errors.isEmpty()) {
        return res.redirect(`/admin/vehicle/edit/${id}`);
      }
      const imageToDelete = req.body.image;
      // only allow deleting files under /uploads/
      if (!imageToDelete || typeof imageToDelete !== 'string' || !imageToDelete.startsWith('/uploads/')) {
        return res.redirect(`/admin/vehicle/edit/${id}`);
      }

      db.get('SELECT * FROM vehicles WHERE id = ?', [id], (err, row) => {
        if (err || !row) return res.redirect(`/admin/vehicle/edit/${id}`);
        let imgs = parseImagesField(row);
        const idx = imgs.indexOf(imageToDelete);
        if (idx === -1) return res.redirect(`/admin/vehicle/edit/${id}`);
        // remove from array
        imgs.splice(idx, 1);

        // delete file from disk
        try {
          const fpath = publicToFsPath(imageToDelete);
          if (fpath && fs.existsSync(fpath)) fs.unlinkSync(fpath);
        } catch (e) { /* ignore unlink errors */ }

        // update imagePath to first or null
        const newPrimary = imgs.length ? imgs[0] : null;
        db.run('UPDATE vehicles SET images = ?, imagePath = ? WHERE id = ?', [JSON.stringify(imgs), newPrimary, id], function (uerr) {
          return res.redirect(`/admin/vehicle/edit/${id}`);
        });
      });
    }
  );



// protect delete with CSRF
app.post('/admin/vehicle/delete/:id', requireAdmin, csrfProtection, (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM vehicles WHERE id = ?', [id], (err, row) => {
    if (err) return res.redirect('/admin/dashboard');
    // delete any images referenced in images column or imagePath
    const imgs = parseImagesField(row);
    imgs.forEach(pub => {
      try {
        const fpath = publicToFsPath(pub);
        if (fpath && fs.existsSync(fpath)) fs.unlinkSync(fpath);
      } catch (e) { /* ignore */ }
    });
    db.run('DELETE FROM vehicles WHERE id = ?', [id], function (derr) {
      return res.redirect('/admin/dashboard');
    });
  });
});

// Download vehicle as JSON
app.get('/admin/vehicle/download/:id', requireAdmin, (req, res) => {
  db.get('SELECT * FROM vehicles WHERE id = ?', [req.params.id], (err, row) => {
    if (err || !row) return res.redirect('/admin/dashboard');
    const filename = `vehicle-${row.id}.json`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(row, null, 2));
  });
});

// Public route vehicle detail
app.get('/vehicle/:id', (req, res) => {
  db.get('SELECT * FROM vehicles WHERE id = ?', [req.params.id], (err, row) => {
    if (err || !row) return res.status(404).send('No encontrado');
    row.images = parseImagesField(row);
    // render a simpler detail template to avoid nested-template issues
    res.render('vehicle-detail-simple', { vehicle: row });
  });
});

// TEST-ONLY: Add vehicle without authentication (for local testing only)
// Use with caution; remove in production.
app.post('/test/add-vehicle-noauth', upload.array('images', 8), (req, res) => {
  try {
    const { make, model, year, price, description, vehicle_type, engine, fuel_type } = req.body;
    const images = (req.files || []).map(f => '/uploads/' + f.filename);
    const imagePath = images.length ? images[0] : null;
    db.run(
      'INSERT INTO vehicles (make, model, year, price, description, imagePath, images, vehicle_type, engine, fuel_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [make, model, year || null, price || null, description || null, imagePath, JSON.stringify(images), vehicle_type || null, engine || null, fuel_type || null],
      function (err) {
        if (err) return res.status(500).json({ ok: false, error: 'DB error', detail: err.message });
        return res.json({ ok: true, id: this.lastID, images });
      }
    );
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// TEST-ONLY: Edit vehicle without authentication (append images)
app.post('/test/edit-vehicle-noauth/:id', upload.array('images', 8), (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM vehicles WHERE id = ?', [id], (err, row) => {
    if (err || !row) return res.status(404).json({ ok: false, error: 'Not found' });
    let existing = parseImagesField(row);
    if (req.files && req.files.length) {
      const newImgs = req.files.map(f => '/uploads/' + f.filename);
      existing = existing.concat(newImgs);
    }
    const imagePath = existing.length ? existing[0] : null;
    db.run('UPDATE vehicles SET images = ?, imagePath = ? WHERE id = ?', [JSON.stringify(existing), imagePath, id], function (uerr) {
      if (uerr) return res.status(500).json({ ok: false, error: 'DB error', detail: uerr.message });
      return res.json({ ok: true, id: id, images: existing });
    });
  });
});

// Change password
app.get('/admin/change-password', requireAdmin, csrfProtection, (req, res) => {
  res.render('admin/change-password', { error: null, success: null, csrfToken: req.csrfToken() });
});

app.post('/admin/change-password', requireAdmin, csrfProtection,
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 6 }),
  body('confirmPassword').custom((val, { req }) => val === req.body.newPassword),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).render('admin/change-password', { error: 'Entrada inválida', success: null, csrfToken: req.csrfToken() });
    const { currentPassword, newPassword } = req.body;
    const adminId = req.session.admin && req.session.admin.id;
    if (!adminId) return res.redirect('/admin/login');
    db.get('SELECT * FROM admins WHERE id = ?', [adminId], async (err, row) => {
      if (err || !row) return res.status(500).render('admin/change-password', { error: 'Error de base de datos', success: null, csrfToken: req.csrfToken() });
      const ok = await comparePassword(currentPassword || '', row.password);
      if (!ok) return res.render('admin/change-password', { error: 'Contraseña actual incorrecta', success: null, csrfToken: req.csrfToken() });
      const newHash = await hashPassword(newPassword);
      db.run('UPDATE admins SET password = ? WHERE id = ?', [newHash, adminId], function (uerr) {
        if (uerr) return res.status(500).render('admin/change-password', { error: 'Error al guardar', success: null, csrfToken: req.csrfToken() });
        res.render('admin/change-password', { error: null, success: 'Contraseña actualizada', csrfToken: req.csrfToken() });
      });
    });
  }
);

// CSRF error handler
app.use((err, req, res, next) => {
  if (err && err.code === 'EBADCSRFTOKEN') {
    // token mismatch
    return res.status(403).send('CSRF token inválido o expirado. Vuelve a cargar la página e intenta de nuevo.');
  }
  next(err);
});

// Start
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
