import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import NavBar from '../../components/NavBar';
import PageNav from '../../components/PageNav';
import useThemeStore from '../../stores/useThemeStore';
import useQuotationStore from '../../stores/useQuotationStore';
import useToastStore from '../../stores/useToastStore';
import PDFDownloadButton from '../../components/pdf/PDFDownloadButton';
import {PDFViewer} from '@react-pdf/renderer';
import HistoricalSourcePDF, {canRenderHistorical} from '../../components/pdf/HistoricalSourcePDF';
import {usePermissions} from '../../permissions/usePermissions';
import { fmt, STATUS_META } from '../../utils/helper';
import { motion } from 'framer-motion';
import Skeleton from '../../components/Sekeleton';
import PreviewQuotationPDF from '../../components/pdf/PreviewQuotationPDF';


const PreviewQuotation = () => {
  const { id } = useParams();
  const {can}=usePermissions();
  const navigate = useNavigate();
  const { theme } = useThemeStore();
  const { showToast } = useToastStore();
  
  const { fetchSingleQuotation, selectedQuotation: Quotation, singleLoading } = useQuotationStore();

  const [nav, setNav] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  useEffect(() => {
    setFetchError(null);
    fetchSingleQuotation(id).catch((err) => {
      setFetchError(err.response?.data?.message || 'Failed to load quotation preview.');
    });
  }, [id]);

  const inv = Quotation;
  const status = inv?.status;
  const statusMeta = STATUS_META[status] || STATUS_META.draft;

  return (
    <div className={`main-container theme-${theme}`}>
      <Header setNav={setNav} nav={nav} />
      <NavBar setNav={setNav} nav={nav} />

      <div className="page-content">
        <PageNav
          pageTitle={`Quotation Preview - ${inv?.customer_document_number || inv?.quotation_number ||inv?.proforma_number}`}
          links={[
            { label: 'Dashboard', to: '/' }, 
            { label: 'Quotations', to: '/quotations' }, 
            { label: 'Preview', active: true }
          ]}
        />

        <motion.div className="sinv-wrapper" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          
          {/* Loading State */}
          {singleLoading && <Skeleton />}

          {/* Error State */}
          {fetchError && !singleLoading && (
            <div className={`sinv-error theme-${theme}`}>
              <div className="sinv-error-icon"><i className="fas fa-triangle-exclamation" /></div>
              <h4>Failed to Load Quotation</h4>
              <p>{fetchError}</p>
              <button 
                className="sinv-retry-btn" 
                onClick={() => window.location.reload()} // Or implement a retry count state if preferred
                type="button"
              >
                <i className="fas fa-rotate-right" /> Retry
              </button>
            </div>
          )}

          {/* Main Content Area */}
          {inv && !singleLoading && (
            <div className="preview-container">
              
              {/* Top Action Bar */}
              <div className={`sinv-hero theme-${theme}`} style={{justifyContent: 'flex-end'}}>
                
                <div className="sinv-hero-actions">
                  {/* This is the button you wanted inside the screen */}
                  <PDFDownloadButton type="quotation" doc={inv} label="Download PDF" />
                  <PDFDownloadButton type="quotation" doc={inv} label="Print" printMode />

                </div>
              
              </div>

              {inv.historical_details ? (can('quotations.download') && canRenderHistorical('quotation',inv) ? <PDFViewer style={{width:'100%',height:'75vh',border:0}}><HistoricalSourcePDF kind="quotation" doc={inv}/></PDFViewer> : <p>Historical PDF unavailable.</p>) : <PreviewQuotationPDF doc={inv}/>}

            </div>
          )}
        </motion.div>

        
      </div>
    </div>
  );
};

export default PreviewQuotation;