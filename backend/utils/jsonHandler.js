const fs = require('fs-extra');
const path = require('path');
const filePath = path.join(__dirname, '../data/energy_data.json');
exports.readData = async ()=> await fs.readJson(filePath);
exports.writeData = async (data)=> await fs.writeJson(filePath, data, { spaces: 2 });
