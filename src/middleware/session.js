'use strict';

const session = require('express-session');
const db = require('../config/db');
const config = require('../config/env');
const MySqlSessionStore = require('../config/sessionStore');

function createSession(namespace, minutes) {
    return session({
        name: 'csirt_' + namespace + '_sid',
        store: new MySqlSessionStore(db, namespace),
        secret: config.sessionSecrets[namespace],
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: 'lax',
            secure: config.isProduction,
            maxAge: minutes * 60000,
        },
    });
}

module.exports = {
    adminSession: createSession('admin', 120),
    reporterSession: createSession('reporter', 30),
};
