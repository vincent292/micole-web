import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  LifeBuoy,
  Mail,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Brand } from "../../components/Brand";
import "../../styles/legal-pages.css";

const SUPPORT_EMAIL = "micole.click@gmail.com";
const LAST_UPDATED = "4 de diciembre de 2026";

type LegalPageKey = "privacy" | "terms" | "deletion" | "support";

function LegalLayout({
  active,
  eyebrow,
  title,
  summary,
  icon,
  children,
}: {
  active: LegalPageKey;
  eyebrow: string;
  title: string;
  summary: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="legal-page">
      <header className="legal-header">
        <div className="legal-container legal-header-inner">
          <Brand />
          <nav className="legal-nav" aria-label="Información legal y soporte">
            <Link to="/">
              <ArrowLeft size={15} /> Inicio
            </Link>
            <Link
              to="/privacidad"
              aria-current={active === "privacy" ? "page" : undefined}
            >
              Privacidad
            </Link>
            <Link
              to="/terminos"
              aria-current={active === "terms" ? "page" : undefined}
            >
              Términos
            </Link>
            <Link
              to="/eliminar-cuenta"
              aria-current={active === "deletion" ? "page" : undefined}
            >
              Eliminar cuenta
            </Link>
            <Link
              to="/soporte"
              aria-current={active === "support" ? "page" : undefined}
            >
              Soporte
            </Link>
          </nav>
        </div>
      </header>

      <main className="legal-container legal-main">
        <section className="legal-hero">
          <span className="legal-eyebrow">
            {icon} {eyebrow}
          </span>
          <h1>{title}</h1>
          <p>{summary}</p>
          <div className="legal-meta">
            <span>Aplicación: MiCole (Web y Android / iOS)</span>
            <span>Última actualización: {LAST_UPDATED}</span>
            <span>
              Contacto:{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
            </span>
          </div>
        </section>
        {children}
      </main>

      <footer className="legal-footer legal-container">
        <span>© {new Date().getFullYear()} MiCole · Gestión escolar</span>
        <div className="legal-footer-links">
          <Link to="/privacidad">Política de privacidad</Link>
          <Link to="/terminos">Términos de uso</Link>
          <Link to="/eliminar-cuenta">Eliminación de cuenta</Link>
          <Link to="/soporte">Soporte y seguridad</Link>
        </div>
      </footer>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <LegalLayout
      active="privacy"
      eyebrow="Privacidad y protección de datos"
      title="Política de Privacidad de MiCole"
      summary="Esta política explica con claridad qué datos recopila MiCole en su plataforma web y en su aplicación móvil (com.micole.android), cómo los protege, con qué proveedores técnicos opera y cómo puedes ejercer tus derechos."
      icon={<ShieldCheck size={14} />}
    >
      <article className="legal-card">
        <h2>1. Quiénes somos y alcance</h2>
        <p>
          <strong>MiCole</strong> es una plataforma privada de gestión
          académica, administrativa y de comunicación escolar diseñada para
          colegios, kínderes, guarderías, personal educativo y familias en
          Bolivia y Latinoamérica. El acceso está restringido a cuentas
          invitadas o autorizadas por cada institución educativa.
        </p>
        <p>
          Cada institución educativa que utiliza MiCole actúa como responsable
          del registro académico, administrativo y familiar de sus estudiantes;
          MiCole actúa como proveedor tecnológico y encargado del tratamiento
          con aislamiento estricto por institución (Row Level Security).
        </p>
      </article>

      <article className="legal-card">
        <h2>2. Datos que recopilamos y para qué los usamos</h2>
        <div className="legal-table-wrap">
          <table className="legal-table">
            <thead>
              <tr>
                <th>Categoría</th>
                <th>Datos tratados</th>
                <th>Finalidad</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Identidad y acceso</td>
                <td>
                  Nombre completo, correo electrónico, rol institucional e
                  identificador de cuenta (correo/contraseña, enlace de acceso o
                  Google Sign-In con permisos <code>openid</code>,{" "}
                  <code>email</code> y <code>profile</code>).
                </td>
                <td>
                  Autenticar al usuario, verificar su institución y aplicar
                  permisos por rol.
                </td>
              </tr>
              <tr>
                <td>Gestión escolar y familiar</td>
                <td>
                  Datos académicos, asistencia, cuaderno escolar, comunicados,
                  mensajes, fichas de inscripción, contactos de emergencia y
                  ficha de cuidado o condiciones médicas ingresadas por la
                  familia o el colegio.
                </td>
                <td>
                  Operar el seguimiento académico, el cuidado diario y la
                  comunicación colegio-familia.
                </td>
              </tr>
              <tr>
                <td>Fotos y documentos</td>
                <td>
                  Imágenes de perfil, galería escolar, tareas y documentos
                  adjuntos únicamente cuando el usuario los selecciona
                  explícitamente.
                </td>
                <td>
                  Compartir actividades autorizadas y respaldar trámites de
                  inscripción o aula.
                </td>
              </tr>
              <tr>
                <td>Ubicación aproximada y precisa (solo personal)</td>
                <td>
                  Coordenadas GPS en primer plano únicamente en el instante en
                  que un docente o miembro del personal presiona marcar entrada
                  o salida.
                </td>
                <td>
                  Comprobar que la marcación laboral se realiza dentro de la
                  sede autorizada. <strong>No</strong> se recopila ubicación en
                  segundo plano ni se solicita ubicación a familias o
                  estudiantes.
                </td>
              </tr>
              <tr>
                <td>Notificaciones push</td>
                <td>
                  Token de dispositivo Firebase Cloud Messaging (FCM) y
                  preferencias de categorías de alerta.
                </td>
                <td>
                  Entregar avisos escolares, salud, recogidas y comunicados
                  solicitados por el usuario.
                </td>
              </tr>
              <tr>
                <td>Pagos escolares</td>
                <td>
                  Referencia de cobro, concepto escolar, importe y estado de
                  confirmación bancaria de cuotas escolares (QR Simple Baneco).
                </td>
                <td>
                  Conciliar mensualidades, matrículas y actividades presenciales
                  del colegio. MiCole no almacena números de tarjeta ni claves
                  bancarias personales de las familias.
                </td>
              </tr>
              <tr>
                <td>Asistente IA («Mica · MiCole IA»)</td>
                <td>
                  Consultas de uso del sistema enviadas voluntariamente por
                  personal autorizado al asistente de ayuda.
                </td>
                <td>
                  Orientar sobre funciones del sistema y redactar borradores de
                  comunicados. Se solicita expresamente no ingresar datos
                  personales de estudiantes ni contraseñas.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>

      <article className="legal-card">
        <h2>3. Proveedores tecnológicos (subencargados)</h2>
        <p>
          MiCole <strong>no vende datos personales</strong>, no muestra
          publicidad conductual y no incorpora SDKs de rastreo publicitario ni
          intercambio de datos con terceros para marketing. Para prestar el
          servicio operamos únicamente con la siguiente infraestructura técnica:
        </p>
        <ul>
          <li>
            <strong>Supabase</strong>: autenticación segura (PKCE), base de
            datos PostgreSQL con aislamiento por institución y funciones de
            servidor.
          </li>
          <li>
            <strong>Firebase Cloud Messaging (Google)</strong>: entrega de
            notificaciones push en dispositivos Android autorizados.
          </li>
          <li>
            <strong>Cloudflare R2</strong>: almacenamiento privado de archivos y
            fotografías escolares con enlaces firmados de corta duración.
          </li>
          <li>
            <strong>Google Gemini API</strong>: procesamiento de consultas de
            ayuda del asistente «Mica» y análisis de documentos importados por
            Dirección.
          </li>
          <li>
            <strong>Banco Económico (Baneco QR Simple)</strong>: generación y
            confirmación de códigos QR bancarios para cuotas escolares
            presenciales cuando la institución habilita la integración.
          </li>
        </ul>
      </article>

      <article className="legal-card">
        <h2>4. Protección de menores y cuentas de estudiantes</h2>
        <p>
          Los datos de estudiantes menores de edad son registrados y gestionados
          exclusivamente por la institución educativa y por sus padres o tutores
          legales autorizados. Si la institución habilita el acceso opcional
          para estudiantes, dicho portal se limita a tareas, agenda, materiales
          y comunicados, sin acceso a pagos, datos médicos, mensajes privados ni
          publicidad.
        </p>
        <p>
          MiCole mantiene tolerancia cero frente a cualquier contenido abusivo o
          que ponga en riesgo a menores. Cualquier incidente puede reportarse de
          inmediato a{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> o desde{" "}
          <Link to="/soporte">nuestro canal de soporte y seguridad</Link>.
        </p>
      </article>

      <article className="legal-card">
        <h2>5. Seguridad, cifrado y almacenamiento local</h2>
        <ul>
          <li>
            Todas las comunicaciones entre la aplicación y el servidor viajan
            cifradas mediante HTTPS/TLS.
          </li>
          <li>
            En Android e iOS, los tokens de sesión se guardan únicamente en el
            almacenamiento seguro del dispositivo (Android Keystore / iOS
            Keychain mediante Expo SecureStore) excluidos de copias de seguridad
            en la nube.
          </li>
          <li>
            La aplicación no mantiene bases de datos escolares sin cifrar para
            uso sin conexión y borra las sesiones locales y tokens push al
            cerrar sesión.
          </li>
        </ul>
      </article>

      <article className="legal-card">
        <h2>6. Conservación y eliminación de cuenta y datos</h2>
        <p>
          Puedes solicitar la eliminación de tu cuenta y tus datos personales en
          cualquier momento desde la app móvil (Perfil →{" "}
          <strong>Eliminar mi cuenta</strong>) o desde nuestra página pública{" "}
          <Link to="/eliminar-cuenta">micole.click/eliminar-cuenta</Link>.
        </p>
        <p>
          Al procesarse la eliminación se revoca tu acceso, se cierran tus
          sesiones y se eliminan tus tokens de notificación y credenciales. Los
          registros históricos académicos, de asistencia y comprobantes de pago
          emitidos por el colegio pertenecen a la institución educativa y pueden
          conservarse por el plazo exigido por la normativa educativa, contable
          o de seguridad aplicable.
        </p>
      </article>

      <article className="legal-card">
        <h2>7. Contacto y cambios a esta política</h2>
        <p>
          Para consultas de privacidad, acceso, rectificación o eliminación de
          datos, escribe a{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> indicando tu
          nombre, correo registrado e institución educativa. Publicaremos
          cualquier actualización relevante en esta misma dirección.
        </p>
      </article>
    </LegalLayout>
  );
}

export function TermsPage() {
  return (
    <LegalLayout
      active="terms"
      eyebrow="Condiciones del servicio"
      title="Términos y Condiciones de Uso"
      summary="Condiciones aplicables al uso de la plataforma web y la aplicación móvil de MiCole por parte de instituciones educativas, personal escolar y familias autorizadas."
      icon={<FileText size={14} />}
    >
      <article className="legal-card">
        <h2>1. Naturaleza del servicio</h2>
        <p>
          MiCole proporciona software de gestión escolar para instituciones
          educativas (dirección, secretaría, docentes) y sus familias
          vinculadas. El acceso depende de una cuenta autorizada por la
          institución correspondiente.
        </p>
      </article>

      <article className="legal-card">
        <h2>2. Cuentas, roles y uso responsable</h2>
        <ul>
          <li>
            Cada usuario es responsable de resguardar sus credenciales y cerrar
            sesión en dispositivos compartidos.
          </li>
          <li>
            Los permisos visibles en la aplicación son determinados por el
            servidor según el rol otorgado por la institución educativa.
          </li>
          <li>
            Está prohibido subir contenido ilegal, ofensivo, difamatorio, que
            vulnere derechos de menores o que intente acceder a datos de otra
            institución.
          </li>
        </ul>
      </article>

      <article className="legal-card">
        <h2>3. Pagos escolares y contratación institucional</h2>
        <p>
          Las cuotas escolares (mensualidades, matrículas, actividades
          presenciales y servicios del colegio) corresponden a servicios
          educativos reales prestados por cada institución educativa. Los
          importes, descuentos, recibos y políticas de devolución de dichas
          cuotas son definidos exclusivamente por la institución correspondiente.
        </p>
        <p>
          Los acuerdos comerciales o licencias institucionales entre MiCole y
          cada colegio se gestionan por vía administrativa institucional fuera
          de la aplicación móvil.
        </p>
      </article>

      <article className="legal-card">
        <h2>4. Asistente de ayuda con IA («Mica · MiCole IA»)</h2>
        <p>
          Mica es una herramienta de orientación operativa sobre el uso de
          MiCole impulsada por modelos de inteligencia artificial (Google
          Gemini). Sus respuestas son informativas, requieren revisión y
          confirmación humana antes de publicar cualquier comunicado, y pueden
          ser reportadas directamente desde la interfaz si resultan inexactas o
          inapropiadas.
        </p>
      </article>

      <article className="legal-card">
        <h2>5. Disponibilidad, propiedad intelectual y contacto</h2>
        <p>
          La marca MiCole, su diseño y su código son propiedad de sus titulares.
          Los registros escolares pertenecen a cada institución educativa. Para
          soporte técnico, reclamos o consultas legales escribe a{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </article>
    </LegalLayout>
  );
}

export function AccountDeletionPage() {
  const mailtoHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    "Solicitud de eliminación de cuenta MiCole",
  )}&body=${encodeURIComponent(
    "Hola equipo de MiCole,\n\nSolicito la eliminación de mi cuenta y datos personales asociados.\n\n- Correo registrado en MiCole: \n- Institución educativa (si aplica): \n- Tipo de solicitud (Eliminar cuenta completa / Eliminar datos específicos): \n\nGracias.",
  )}`;

  return (
    <LegalLayout
      active="deletion"
      eyebrow="Control de cuenta y datos"
      title="Eliminación de cuenta y datos en MiCole"
      summary="Aquí puedes iniciar la eliminación de tu cuenta de MiCole (com.micole.android) incluso si ya desinstalaste la aplicación, y consultar qué datos se eliminan y cuáles pueden conservarse por obligación escolar o legal."
      icon={<Trash2 size={14} />}
    >
      <article className="legal-card">
        <h2>Opción 1: Desde la aplicación móvil MiCole</h2>
        <ol>
          <li>Abre la app <strong>MiCole</strong> e inicia sesión con tu cuenta.</li>
          <li>Toca el ícono de tu <strong>Perfil</strong> en la barra superior.</li>
          <li>
            Selecciona <strong>Eliminar mi cuenta</strong> dentro de la sección
            <em> Privacidad y cuenta</em>.
          </li>
          <li>
            Revisa el detalle de datos que se borrarán y confirma tu solicitud.
            La app desconectará tus notificaciones push, cerrará tu sesión local
            y registrará/abrirá tu solicitud de eliminación.
          </li>
        </ol>
      </article>

      <article className="legal-card">
        <h2>Opción 2: Solicitud web (sin necesidad de reinstalar la app)</h2>
        <p>
          Si ya no tienes la aplicación instalada o prefieres gestionarlo desde
          tu correo registrado, envía tu solicitud directamente a nuestro equipo
          de privacidad:
        </p>
        <div className="legal-callout">
          <strong>Correo oficial de eliminación de cuentas:</strong>{" "}
          <a href={mailtoHref}>{SUPPORT_EMAIL}</a>
          <br />
          Incluye el <strong>correo electrónico registrado en MiCole</strong> y,
          si corresponde, el nombre de tu institución educativa para verificar tu
          identidad.
        </div>
        <div className="legal-actions">
          <a className="btn btn-primary" href={mailtoHref}>
            <Mail size={16} /> Enviar solicitud de eliminación por correo
          </a>
          <Link className="btn btn-secondary" to="/privacidad">
            Leer Política de Privacidad
          </Link>
        </div>
      </article>

      <article className="legal-card">
        <h2>Qué datos se eliminan y qué registros se conservan</h2>
        <h3>Se eliminan al completarse la solicitud (plazo máximo: 15 días hábiles)</h3>
        <ul>
          <li>
            Tu cuenta de autenticación en MiCole (acceso con correo/contraseña o
            vínculo Google Sign-In) y sesiones activas.
          </li>
          <li>
            Tokens de dispositivos para notificaciones push (FCM) y preferencias
            locales de alertas.
          </li>
          <li>
            Datos de perfil personal que no formen parte de un expediente
            escolar obligatorio.
          </li>
        </ul>

        <h3>Datos que pueden conservarse por normativa escolar, contable o de seguridad</h3>
        <div className="legal-callout legal-callout-warn">
          MiCole presta servicio a instituciones educativas. Los historiales
          académicos oficiales (calificaciones, kardex, boletines, asistencia
          escolar), los recibos o registros de pagos escolares ya emitidos y los
          registros mínimos de auditoría de seguridad pueden conservarse bajo
          custodia de la institución educativa correspondiente durante el plazo
          exigido por la normativa educativa y tributaria vigente. Si necesitas
          rectificar o suprimir registros escolares oficiales, también
          coordinaremos tu pedido con la Dirección de tu colegio.
        </div>
      </article>
    </LegalLayout>
  );
}

export function SupportPage() {
  return (
    <LegalLayout
      active="support"
      eyebrow="Ayuda y seguridad"
      title="Soporte, contacto y seguridad infantil"
      summary="Canales oficiales de atención para familias, docentes e instituciones que utilizan MiCole, así como nuestro canal prioritario de reporte de seguridad."
      icon={<LifeBuoy size={14} />}
    >
      <article className="legal-card">
        <h2>Contacto oficial de soporte</h2>
        <p>
          Para problemas de acceso, invitaciones escolares, dudas técnicas o
          solicitudes de privacidad, contáctanos por correo electrónico:
        </p>
        <div className="legal-callout">
          <strong>Correo de soporte:</strong>{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          <br />
          <strong>Sitio web oficial:</strong>{" "}
          <a href="https://www.micole.click">https://www.micole.click</a>
          <br />
          <strong>Tiempo estimado de respuesta:</strong> 24 a 48 horas hábiles.
        </div>
      </article>

      <article className="legal-card">
        <h2>Estándares de seguridad infantil y reporte de abuso</h2>
        <p>
          MiCole prohíbe estrictamente cualquier contenido o conducta que
          constituya abuso o explotación sexual infantil (CSAE/CSAM), acoso o
          riesgo para menores. El acceso a cada comunidad escolar es privado y
          controlado por la dirección de la institución.
        </p>
        <p>
          Si detectas un contenido inapropiado, un uso indebido de la plataforma
          o una respuesta inadecuada del asistente IA «Mica», repórtalo de
          inmediato escribiendo a{" "}
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
              "Reporte urgente de seguridad · MiCole",
            )}`}
          >
            {SUPPORT_EMAIL}
          </a>{" "}
          con el asunto <strong>Reporte urgente de seguridad</strong>. Atendemos
          reportes de seguridad infantil con prioridad máxima (menos de 24 horas)
          y colaboramos con las autoridades competentes cuando corresponda.
        </p>
      </article>
    </LegalLayout>
  );
}
