module.exports = (req, res) => {
    try {
        const app = require("../API do sistema escolar/server.js");
        return app(req, res);
    } catch (erro) {
        return res.status(500).json({
            mensagem: erro.message,
            detalhe: erro.stack
        });
    }
};
