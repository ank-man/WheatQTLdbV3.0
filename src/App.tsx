import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import About from './pages/About'
import FAQ from './pages/FAQ'
import Tutorial from './pages/Tutorial'
import Statistics from './pages/Statistics'
import Team from './pages/Team'
import Contact from './pages/Contact'
import UsefulLinks from './pages/UsefulLinks'
import DataIndex from './pages/DataIndex'
import DownloadsPage from './pages/DownloadsPage'
import ExpressionPage from './pages/ExpressionPage'
import ConvertPage from './pages/ConvertPage'
import QTLPage from './pages/QTLPage'
import MultiTraitQTLPage from './pages/MultiTraitQTLPage'
import MetaQTLPage from './pages/MetaQTLPage'
import HotspotsPage from './pages/HotspotsPage'
import PangenomePage from './pages/PangenomePage'
import PedigreePage from './pages/PedigreePage'
import Map from './pages/Map'
import EpistaticPage from './pages/EpistaticPage'
import CandidateGenesPage from './pages/CandidateGenesPage'
import AdvancedSearch from './pages/AdvancedSearch'
import Credits from './pages/Credits'
import PublicationsPage from './pages/PublicationsPage'
import LinkageMapsPage from './pages/LinkageMapsPage'
import NewsPage from './pages/NewsPage'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/tutorial" element={<Tutorial />} />
        <Route path="/statistics" element={<Statistics />} />
        <Route path="/data" element={<DataIndex />} />
        <Route path="/downloads" element={<DownloadsPage />} />
        <Route path="/expression" element={<ExpressionPage />} />
        <Route path="/convert" element={<ConvertPage />} />
        <Route path="/data/qtl" element={<QTLPage />} />
        <Route path="/data/multi-trait" element={<MultiTraitQTLPage />} />
        <Route path="/data/metaqtl" element={<MetaQTLPage />} />
        <Route path="/hotspots" element={<HotspotsPage />} />
        <Route path="/pangenome" element={<PangenomePage />} />
        <Route path="/pedigree" element={<PedigreePage />} />
        <Route path="/map" element={<Map />} />
        <Route path="/data/linkage-maps" element={<LinkageMapsPage />} />
        <Route path="/data/epistatic" element={<EpistaticPage />} />
        <Route path="/data/candidate-genes" element={<CandidateGenesPage />} />
        <Route path="/search" element={<AdvancedSearch />} />
        <Route path="/team" element={<Team />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/news" element={<NewsPage />} />
        <Route path="/publications" element={<PublicationsPage />} />
        <Route path="/credits" element={<Credits />} />
        <Route path="/links" element={<UsefulLinks />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}
