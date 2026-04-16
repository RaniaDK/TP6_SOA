// userResolver.js
const dbPromise = require('./db');

function toJson(doc) { return doc ? doc.toJSON() : null; }

async function findByEmail(usersCollection, email) {
    return usersCollection.findOne({ selector: { email } }).exec();
}

async function ensureUniqueEmail(usersCollection, email, excludedId = null) {
    const existing = await findByEmail(usersCollection, email);
    if (existing && existing.primary !== excludedId) throw new Error('Adresse e-mail déjà utilisée');
}

module.exports = {
    user: async ({ id }) => {
        const { users, devices } = await dbPromise;
        const doc = await users.findOne(id).exec();
        const user = toJson(doc);
        if (!user) return null;
        const userDevices = await devices.find({ selector: { userId: id } }).exec();
        user.devices = userDevices.map(d => d.toJSON());
        return user;
    },

    users: async () => {
        const { users, devices } = await dbPromise;
        const docs = await users.find().exec();
        return await Promise.all(docs.map(async doc => {
            const user = toJson(doc);
            const userDevices = await devices.find({ selector: { userId: user.id } }).exec();
            user.devices = userDevices.map(d => d.toJSON());
            return user;
        }));
    },

    addUser: async ({ name, email, password }) => {
        const { users, persistUsers, createId } = await dbPromise;
        await ensureUniqueEmail(users, email);
        const inserted = await users.insert({ id: createId(), name, email, password });
        await persistUsers();
        return inserted.toJSON();
    },

    updateUser: async ({ id, name, email, password }) => {
        const { users, persistUsers } = await dbPromise;
        const doc = await users.findOne(id).exec();
        if (!doc) return null;
        await ensureUniqueEmail(users, email, id);
        const updated = await doc.incrementalPatch({ name, email, password });
        await persistUsers();
        return updated.toJSON();
    },

    deleteUser: async ({ id }) => {
        const { users, devices, persistUsers, persistDevices } = await dbPromise;
        const userDoc = await users.findOne(id).exec();
        if (!userDoc) return false;

        // Supprimer les devices liés
        const linkedDevices = await devices.find({ selector: { userId: id } }).exec();
        await Promise.all(linkedDevices.map(d => d.remove()));
        await persistDevices();

        await userDoc.remove();
        await persistUsers();
        return true;
    },

    // Devices
    addDevice: async ({ userId, name, type, serialNumber, status }) => {
        const { users, devices, persistDevices, createId } = await dbPromise;
        const user = await users.findOne(userId).exec();
        if (!user) throw new Error("Utilisateur non trouvé");
        const inserted = await devices.insert({ id: createId(), userId, name, type, serialNumber, status });
        await persistDevices();
        return inserted.toJSON();
    }
};