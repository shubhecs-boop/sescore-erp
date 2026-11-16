
CREATE TABLE public.document_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  signer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  signer_name text NOT NULL,
  signer_email text,
  signer_role text,
  signature_type text NOT NULL DEFAULT 'typed' CHECK (signature_type IN ('typed','drawn','uploaded')),
  signature_data text NOT NULL,
  signed_at timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text,
  status text NOT NULL DEFAULT 'signed' CHECK (status IN ('pending','signed','declined','revoked')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_doc_sig_document ON public.document_signatures(document_id);
CREATE INDEX idx_doc_sig_signer ON public.document_signatures(signer_user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_signatures TO authenticated;
GRANT ALL ON public.document_signatures TO service_role;
ALTER TABLE public.document_signatures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "doc_sig_read_company" ON public.document_signatures FOR SELECT TO authenticated
USING (is_global_viewer() OR EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_signatures.document_id AND d.company_id = current_company_id()));
CREATE POLICY "doc_sig_write" ON public.document_signatures FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_signatures.document_id AND d.company_id = current_company_id()));
CREATE POLICY "doc_sig_update" ON public.document_signatures FOR UPDATE TO authenticated
USING (has_role(auth.uid(),'super_admin'::app_role) OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'director'::app_role) OR has_role(auth.uid(),'project_manager'::app_role) OR created_by = auth.uid());
CREATE POLICY "doc_sig_delete" ON public.document_signatures FOR DELETE TO authenticated
USING (has_role(auth.uid(),'super_admin'::app_role) OR has_role(auth.uid(),'admin'::app_role));

CREATE TABLE public.document_ocr (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  language text DEFAULT 'en',
  ocr_text text,
  ai_summary text,
  ai_tags text[],
  confidence numeric,
  page_count integer,
  processed_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(document_id, version)
);
CREATE INDEX idx_doc_ocr_document ON public.document_ocr(document_id);
CREATE INDEX idx_doc_ocr_status ON public.document_ocr(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_ocr TO authenticated;
GRANT ALL ON public.document_ocr TO service_role;
ALTER TABLE public.document_ocr ENABLE ROW LEVEL SECURITY;

CREATE POLICY "doc_ocr_read_company" ON public.document_ocr FOR SELECT TO authenticated
USING (is_global_viewer() OR EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_ocr.document_id AND d.company_id = current_company_id()));
CREATE POLICY "doc_ocr_insert" ON public.document_ocr FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_ocr.document_id AND d.company_id = current_company_id()));
CREATE POLICY "doc_ocr_update" ON public.document_ocr FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_ocr.document_id AND d.company_id = current_company_id()));

CREATE TABLE public.document_retention (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE UNIQUE,
  retention_months integer NOT NULL DEFAULT 84,
  expiry_date date,
  alert_days_before integer NOT NULL DEFAULT 30,
  watermark_text text,
  disposal_status text NOT NULL DEFAULT 'active' CHECK (disposal_status IN ('active','flagged','expired','disposed')),
  disposed_at timestamptz,
  disposed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_doc_ret_expiry ON public.document_retention(expiry_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_retention TO authenticated;
GRANT ALL ON public.document_retention TO service_role;
ALTER TABLE public.document_retention ENABLE ROW LEVEL SECURITY;

CREATE POLICY "doc_ret_read_company" ON public.document_retention FOR SELECT TO authenticated
USING (is_global_viewer() OR EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_retention.document_id AND d.company_id = current_company_id()));
CREATE POLICY "doc_ret_write" ON public.document_retention FOR ALL TO authenticated
USING (has_role(auth.uid(),'super_admin'::app_role) OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'director'::app_role) OR has_role(auth.uid(),'project_manager'::app_role))
WITH CHECK (EXISTS (SELECT 1 FROM public.documents d WHERE d.id = document_retention.document_id AND d.company_id = current_company_id()));

CREATE TRIGGER trg_doc_sig_updated BEFORE UPDATE ON public.document_signatures FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_doc_ocr_updated BEFORE UPDATE ON public.document_ocr FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_doc_ret_updated BEFORE UPDATE ON public.document_retention FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
