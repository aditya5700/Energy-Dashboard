const express = require('express');
const cors = require('cors');
const energyRoutes = require('./routes/energy');
const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/energy', energyRoutes);

const PORT = 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
