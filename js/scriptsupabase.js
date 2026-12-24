

// Nouvelle configuration 

const supabaseUrl = "https://sffvztufdgdsqsphfvex.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNmZnZ6dHVmZGdkc3FzcGhmdmV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE5Nzg0NDYsImV4cCI6MjEwNzU1NDQ0Nn0.lHPCOEfp0905dd_zroUg26vxI5ROSZo3qzynLzOvhNo";

// Supabase conserve la session dans localStorage par defaut. On limite sa
// duree a l'onglet et on efface l'ancienne cle persistante si elle existe.
try {
    const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
    window.localStorage.removeItem(`sb-${projectRef}-auth-token`);
} catch (error) {
    console.warn("Nettoyage de l'ancienne session locale impossible.", error);
}

const supabaseClient = window.supabase.createClient(
    supabaseUrl,
    supabaseKey,
    {
        auth: {
            storage: window.sessionStorage,
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

window.supabaseClient = supabaseClient;

const signedStorageUrlCache = new Map();

function getStorageObjectPath(bucket, value) {
    if (!value) return null;

    let url;
    try {
        url = new URL(String(value), window.location.href);
    } catch {
        return null;
    }

    const prefixes = [
        `/storage/v1/object/public/${bucket}/`,
        `/storage/v1/object/sign/${bucket}/`
    ];
    const prefix = prefixes.find((candidate) => url.pathname.includes(candidate));
    if (!prefix) return null;

    if (/^[a-z][a-z0-9+.-]*:/i.test(String(value)) &&
        url.origin !== new URL(supabaseUrl).origin) {
        throw new Error("Le fichier stocké ne provient pas du projet Supabase configuré.");
    }

    const path = url.pathname.slice(url.pathname.indexOf(prefix) + prefix.length);
    if (!path) return null;

    try {
        return path.split("/").map((part) => decodeURIComponent(part)).join("/");
    } catch {
        throw new Error("Le chemin du fichier stocké est invalide.");
    }
}

window.ipCenterStorage = Object.freeze({
    isStorageUrl(bucket, value) {
        return Boolean(getStorageObjectPath(bucket, value));
    },
    async signedUrl(bucket, value, expiresIn = 3600) {
        const path = getStorageObjectPath(bucket, value);
        if (!path) {
            if (!value) return "";
            let externalUrl;
            try {
                externalUrl = new URL(String(value));
            } catch {
                return value;
            }
            if (externalUrl.protocol === "http:") {
                throw new Error("Les ressources externes doivent utiliser HTTPS.");
            }
            return value;
        }

        const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
        if (sessionError) throw sessionError;
        const userId = sessionData.session?.user?.id || "";
        const cacheKey = `${userId}:${bucket}:${path}`;
        const cached = signedStorageUrlCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) return cached.url;

        const { data, error } = await supabaseClient.storage
            .from(bucket)
            .createSignedUrl(path, expiresIn);
        if (error) throw error;
        if (!data?.signedUrl) {
            throw new Error("Supabase n’a pas retourné de lien sécurisé pour le fichier.");
        }

        signedStorageUrlCache.set(cacheKey, {
            url: data.signedUrl,
            expiresAt: Date.now() + Math.max(0, expiresIn - 60) * 1000
        });
        return data.signedUrl;
    }
});


// verification de la connexion


async function verifierConnexionSupabase() {
    const { data, error } = await supabaseClient
        .from("formations")
        .select("id")
        .limit(1);

    if (error) {
        console.error("Erreur de lecture Supabase :", error.message);
        return;
    }

    console.log("Connexion à la base réussie.", data);
}

verifierConnexionSupabase();


