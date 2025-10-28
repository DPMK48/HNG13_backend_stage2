const express = require('express');
const router = express.Router();
const ctrl = require('./controllers/countries');

router.post('/countries/refresh', ctrl.refreshCountries);
router.get('/countries', ctrl.getAllCountries);
router.get('/countries/image', ctrl.serveImage);
router.get('/countries/:name', ctrl.getCountryByName);
router.delete('/countries/:name', ctrl.deleteCountry);
router.get('/status', ctrl.getStatus);

module.exports = router;
