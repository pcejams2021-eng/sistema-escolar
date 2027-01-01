const db = require("./database.js");
const app = require("./server.js");

module.exports = (req, res) => {
    try {
        return app(req, res);
    } catch (erro) {
        return res.status(500).json({
            mensagem: erro.message,
            detalhe: erro.stack
        });
    }
};


