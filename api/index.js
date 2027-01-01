module.exports = (req, res) => {
    try {
        const app = require("./server.js");
        return app(req, res);
    } catch (erro) {
        return res.status(500).json({
            mensagem: erro.message,
            detalhe: erro.stack
        });
    }
};

