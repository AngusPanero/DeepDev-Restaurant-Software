import type { ReactNode } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import { SessionProvider } from "../contexts/SessionContext";
import Footer from "../footer/Footer";
import NavBarCorporate from "../navbar/NavBarCorporate";
import PoliticaCookiesCorporate from "../PoliticasGenerales/PoliticaCookies";
import Contact from "../contact/Contact";
import Home from "../home/Home";
/* import Error from "../processMessages/Error"; */
import PrivateRoute from "./PrivateRoute";
import Error404 from "../processMessages/Error404";
/* import ProcessOk from "../processMessages/ProcessOk"; */
import CompanyInfo from "../company/CompanyInfo";
import Products from "../products/Products";
import Cookies from "../cookies/Cookies";
/* import Loader from "../loader/Loader"; */
import AdminDashboard from "../admin/AdminDashboard";
import PoliticaPrivacidad from "../PoliticasGenerales/PoliticasPrivacidad";
import UserDashboard from "../user/UserDashboard";
import TerminosCondiciones from "../PoliticasGenerales/TerminosCondiciones";
import SuperAdminDashboard from "../superAdmin/SuperAdminDashboard";
import LocalDevice from "../local/LocalDevice";
import Online, { OnlineStatus } from "../online/Online";
import Driver from "../driver/Driver";
import Shows from "../shows/Shows";
import PagoResultado from "../pago/PagoResultado";
import Sistema from "../pages/Sistema";
/* import MaintenanceGate from "../maintenance/MaintenanceGate"; */

const BARE_PATHS = ["/local", "/reparto", "/pago", "/onlineOrders/estado", "/sistema"];

const SiteChrome = ({ children }: { children: ReactNode }) => {
    const { pathname } = useLocation();
    const bare = BARE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    return bare ? null : <>{children}</>;
};

const AppRouter = () => {
    return (
        <Router>
            {/* <MaintenanceGate> */}
            <SessionProvider>
                <SiteChrome>
                    <Cookies />
                    <NavBarCorporate />
                </SiteChrome>
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/products" element={<Products />} />
                    <Route path="/company" element={<CompanyInfo />} />
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/shows" element={<Shows />} />
                    <Route path="/policy-cookies" element={<PoliticaCookiesCorporate />} />
                    <Route path="/policy-privacy" element={<PoliticaPrivacidad />} />
                    <Route path="/policy-terms" element={<TerminosCondiciones />} />
                    <Route path="/*" element={<Error404 />} />
                    {/* <Route path="/loader" element={<Loader />} />
                    <Route path="/error" element={<Error errorMessage="Error 404: Página no encontrada" />} />
                    <Route path="/ok" element={<ProcessOk processMessage="Proceso completado con éxito" />} /> */}
                    {/* Tiene Acceso solo el admin con la prop pasada */}
                    <Route path="/local" element={<LocalDevice />} />
                    {/* Pedidos online (públicos: el back decide si el restaurante tiene el módulo) */}
                    <Route path="/onlineOrders" element={<Online />} />
                    <Route path="/onlineOrders/estado" element={<OnlineStatus />} />
                    <Route path="/pago" element={<PagoResultado />} />
                    <Route path="/admin" element={<PrivateRoute role="admin"><AdminDashboard /></PrivateRoute>} />
                    <Route path="/superadmin" element={<PrivateRoute role="superadmin"><SuperAdminDashboard /></PrivateRoute>} />
                    <Route path="/dashboard" element={<PrivateRoute role="cliente"><UserDashboard /></PrivateRoute>} />
                    <Route path="/reparto" element={<PrivateRoute role="repartidor"><Driver /></PrivateRoute>} />

                    {/*ART SYSTEM*/}
                    <Route path="/sistema" element={<PrivateRoute role="admin"><Sistema /></PrivateRoute>} />
                </Routes>
                <SiteChrome>
                    <Footer />
                </SiteChrome>
            </SessionProvider>
            {/* </MaintenanceGate> */}
        </Router>
    );
}

export default AppRouter;