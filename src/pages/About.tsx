
import { Link } from "react-router-dom";
import { useSiteImages } from "../context/useSiteImages";

function About() {
  const { siteImages } = useSiteImages();

  return (
    <div className="about-page">
      {/* HERO */}
      <section className="about-hero">
        <div className="about-hero-image about-us">
          {siteImages.storyImage ? (
            <img
              src={siteImages.storyImage}
              alt="OFELIA — Arte en seda"
              className="home-editorial-image hero-editorial-image"
            />
          ) : (
            <div className="story-image-placeholder">
              <span>EDITORIAL IMAGE</span>
            </div>
          )}
        </div>

        <div className="about-hero-content">
          <p className="eyebrow">Nuestra Historia</p>
          <h1>El legado de Ofelia</h1>
          <p>
            Una marca, un legado y una forma de expresarnos.
          </p>
        </div>
      </section>

      {/* ORIGIN */}
      <section className="about-origin section-spacing">
        <div className="about-origin-image">
           <img
              src={siteImages.heroImage}
              alt="OFELIA — Arte en seda"
              className="home-editorial-image hero-editorial-image"
            />
        </div>

        <div className="about-origin-content">
          <p className="eyebrow">WHERE IT ALL BEGINS</p>
          <h2>Todo comienza con ella.</h2>

          <p>
            Ofelia nace inspirada en nuestra abuela: en su esencia,
            en los recuerdos que nos acompañan y en esas pequeñas
            cosas que hacen que una historia sea única.
          </p>

          <p>
            Su nombre se convirtió en el punto de partida de una
            marca creada para celebrar la individualidad, la belleza
            de los detalles y las distintas formas de expresarnos.
          </p>
        </div>
      </section>

      {/* QUOTE */}
      <section className="about-quote">
        <p className="eyebrow">NUESTRA FILOSOFÍA</p>

        <blockquote>
          “Creamos piezas únicas, versátiles y atemporales que se
          reinventan con cada forma de llevarlas”
        </blockquote>

        <span>LA ESENCIA DE OFELIA</span>
      </section>

      {/* VALUES */}
      <section className="about-values">
        <div>
          <p className="eyebrow">01 / PERSONALITY</p>
          <h3>Tu estilo, tus reglas.</h3>
          <p>
            Piezas que te invitan a experimentar y expresarte
            a tu manera.
          </p>
        </div>

        <div>
          <p className="eyebrow">02 / VERSATILITY</p>
          <h3>Muchas formas de llevarlo.</h3>
          <p>
            Un mismo pañuelo puede contar historias diferentes
            según cómo decidas usarlo.
          </p>
        </div>

        <div>
          <p className="eyebrow">03 / MEANING</p>
          <h3>Más que un accesorio.</h3>
          <p>
            Diseños que nacen de una inspiración y encuentran
            un nuevo significado en quien los lleva.
          </p>
        </div>
      </section>

      {/* CLOSING */}
      <section className="about-closing">
        <div className="about-closing-content">
          <p className="eyebrow">TU HISTORIA, TU OFELIA</p>
          <h2>Hechas para ser parte de tu historia.</h2>

          <Link to="/productos" className="text-link">
            DESCUBRIR LA COLECCIÓN <span>↗</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

export default About;
