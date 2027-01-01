const path = require("path");

module.exports = (req, res) => {
    try {
        const caminhoServidor = path.resolve(__dirname, "..", "API do sistema escolar", "server.js");
        const app = require(caminhoServidor);
        return app(req, res);
    } catch (erro) {
        return res.status(500).json({
            mensagem: erro.message,
            detalhe: erro.stack
        });
    }
};
