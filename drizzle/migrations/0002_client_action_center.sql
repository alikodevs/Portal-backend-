CREATE TABLE public.client_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), client_id uuid NOT NULL REFERENCES public.clients(id), matter_id uuid REFERENCES public.matters(id), type text NOT NULL CHECK (type IN ('upload','sign','pay','form','question','confirm','review')), title text NOT NULL, why text, due_date timestamptz, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','submitted','done','needs_changes')), reason text, ref_id uuid, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_tasks TO authenticated;
GRANT ALL ON public.client_tasks TO service_role;
ALTER TABLE public.client_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff manage tenant client actions" ON public.client_tasks FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.tenant_id=client_tasks.tenant_id)) WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.tenant_id=client_tasks.tenant_id));
CREATE POLICY "Clients read their actions" ON public.client_tasks FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id=client_tasks.client_id AND c.user_id=auth.uid() AND c.tenant_id=client_tasks.tenant_id));
CREATE POLICY "Clients submit their actions" ON public.client_tasks FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.clients c WHERE c.id=client_tasks.client_id AND c.user_id=auth.uid() AND c.tenant_id=client_tasks.tenant_id)) WITH CHECK (EXISTS (SELECT 1 FROM public.clients c WHERE c.id=client_tasks.client_id AND c.user_id=auth.uid() AND c.tenant_id=client_tasks.tenant_id));
CREATE OR REPLACE FUNCTION public.validate_client_action() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id=NEW.client_id AND c.tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Client and firm do not match'; END IF;
 IF NEW.matter_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.matters m WHERE m.id=NEW.matter_id AND m.client_id=NEW.client_id AND m.tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'Case and client do not match'; END IF;
 IF TG_OP='UPDATE' AND current_user='authenticated' AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.tenant_id=OLD.tenant_id) THEN
  IF OLD.status NOT IN ('open','needs_changes') OR NEW.status<>'submitted' OR (to_jsonb(NEW)-'status') IS DISTINCT FROM (to_jsonb(OLD)-'status') THEN RAISE EXCEPTION 'Clients can only submit an open action' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.validate_client_action() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_client_action BEFORE INSERT OR UPDATE ON public.client_tasks FOR EACH ROW EXECUTE FUNCTION public.validate_client_action();
CREATE INDEX client_tasks_client_status_idx ON public.client_tasks(client_id,status,due_date);