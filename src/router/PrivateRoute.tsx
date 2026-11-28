import { useEffect, useRef, useState, type ReactNode } from "react";
import axios from "axios";
import { Navigate, useLocation } from "react-router-dom";
import { UseSession, roleOf, homeForRole, type Role } from "../contexts/SessionContext.js";
import Error from "../processMessages/Error.js";
import Loader from "../loader/Loader.js";

interface PrivateRouteProps {
    children: ReactNode;
    // role="admin" → solo dueños de restaurante · role={["admin", "encargado"]} → cualquiera de esos
    // Sin role → cualquier usuario logueado
    role?: Role | Role[];
    // Compatibilidad con <PrivateRoute adminOnly> (zona DeepDev, equivale a role="superadmin")
    adminOnly?: boolean;
}

// Roles que trabajan dentro de un restaurante: sin local asignado no tienen nada que ver
const TENANT_ROLES: Role[] = ["admin", "encargado", "repartidor"];

// IMPORTANTE: este guard es solo UX. La seguridad real está en el backend:
// cada endpoint tiene verifyToken.requireRole(...) y, si es de un local, requireBranch. Una respuesta HTTP
// se puede modificar con un proxy (Burp), así que el frontend nunca es una barrera.
const PrivateRoute = ({ children, role, adminOnly = false }: PrivateRouteProps) => {
    const { user, loading } = UseSession();
    const [status, setStatus] = useState<string>("loading");
    const [blockedMinutes, setBlockedMinutes] = useState<number | null>(null);
    // Evita contar dos veces la misma visita (React StrictMode corre los efectos dos veces)
    const visitReported = useRef(false);
    // A dónde mandar a alguien logueado que entró a una zona que no es la suya
    const [redirectTo, setRedirectTo] = useState<string | null>(null);
    const { pathname } = useLocation();

    // Clave estable para el efecto (un array nuevo en cada render lo dispararía en bucle)
    const allowedKey = (role ? (Array.isArray(role) ? role : [role]) : adminOnly ? ["superadmin"] : []).join(",");
    const allowed = allowedKey ? (allowedKey.split(",") as Role[]) : null;
    // Zonas de panel (DeepDev y dueño): una visita sin sesión suma un strike a la IP
    const protectedZone = allowed?.some((r) => r === "superadmin" || r === "admin") === true;

    useEffect(() => {
        let cancelled = false;
        setStatus("loading");
        setRedirectTo(null);

        if (loading) return;

        if (!user) {
            // Zona admin sin sesión: se le avisa al servidor, que cuenta la visita
            // por IP (10 en 1 hora → bloqueo temporal). No manda la cookie a
            // propósito, así nunca puede banear una cuenta desde acá.
            if (protectedZone && !visitReported.current) {
                visitReported.current = true;
                axios
                    .post(`${import.meta.env.VITE_API_URL}/security/admin-visit`, { path: window.location.pathname }, { withCredentials: false })
                    .catch((error) => {
                        if (cancelled) return;
                        if (error.response?.data?.code === "IP_BLOCKED") {
                            setBlockedMinutes(error.response.data.retryAfterMinutes ?? null);
                            setStatus("ip-blocked");
                        }
                    });
            }
            setStatus("unauth");
            return;
        }

        const verifyAccess = async () => {
            try {
                // El rol se toma SIEMPRE de lo que devuelve el servidor (/me),
                // nunca del user del contexto (que viene de /login o /check-auth
                // y pudo haber sido manipulado).
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/me`, {
                    withCredentials: true
                });

                if (cancelled) return;

                const serverUser = response.data?.user;
                if (response.status !== 200 || !serverUser?.uid) {
                    setStatus("unauth");
                    return;
                }

                // Si el uid del servidor no coincide con el del contexto, algo está mal
                if (serverUser.uid !== user?.uid) {
                    setStatus("unauth");
                    return;
                }

                const serverRole = roleOf(serverUser);

                // Dueño, encargado o repartidor sin restaurante asignado: el back
                // le va a contestar 403 en todo, así que no se lo deja pasar
                if (TENANT_ROLES.includes(serverRole) && !serverUser.tenantId) {
                    setStatus("no-tenant");
                    return;
                }

                if (allowed && !allowed.includes(serverRole)) {
                    // Cada uno vuelve a su pantalla. Si su pantalla es justo esta
                    // (ruta mal configurada), se muestra el error en vez de un bucle.
                    const home = homeForRole(serverUser);
                    if (home !== pathname) setRedirectTo(home);
                    setStatus("wrong-role");
                    return;
                }

                setStatus("ok");
            } catch (error: any) {
                if (cancelled) return;
                const code = error.response?.data?.code;
                if (code === "USER_BANNED" || error.response?.data?.message === "Banned") {
                    setStatus("banned");
                } else if (code === "auth/email-not-verified") {
                    setStatus("not-verified");
                } else {
                    setStatus("unauth");
                }
            }
        };

        verifyAccess();

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- allowed y protectedZone salen de allowedKey
    }, [user, loading, allowedKey, pathname]);

    if (loading || status === "loading") {
        return <Loader />;
    }

    if (status === "ip-blocked") {
        return <Error errorMessage={
            "Se detectaron demasiados intentos de acceso a esta zona desde tu conexión. " +
            "El acceso quedó bloqueado temporalmente" +
            (blockedMinutes ? `: probá de nuevo en ${blockedMinutes} min.` : ".")
        } />;
    }

    if (status === "wrong-role") {
        // replace: el botón "atrás" no lo vuelve a traer a la zona ajena
        if (redirectTo) return <Navigate to={redirectTo} replace />;
        return <Error errorMessage={"Acceso Restringido: No corresponde a tu tipo de cuenta."} />;
    }

    if (status === "no-tenant") {
        return <Error errorMessage={"Tu cuenta todavía no tiene un restaurante asignado. Contactá con DeepDev."} />;
    }

    if (status === "banned") {
        return <Error errorMessage={"Usuario Baneado, contactate con DeepDev."} />;
    }

    if (status === "not-verified") {
        return <Error errorMessage={"Verificá tu email antes de ingresar."} />;
    }

    if (status === "unauth" || !user) {
        return <Error errorMessage={"No autorizado, por favor inicia sesión."} />;
    }

    // Solo si todo está OK, renderizamos los children (el dashboard o la vista protegida)
    return status === "ok" ? <>{children}</> : null;
};

export default PrivateRoute;