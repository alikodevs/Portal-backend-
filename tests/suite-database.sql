BEGIN;
DO $$
DECLARE f uuid; c uuid; m uuid; mt uuid; account uuid; doc uuid; blocked boolean := false;
BEGIN
 SELECT id INTO f FROM public.firms LIMIT 1;
 INSERT INTO public.clients(tenant_id,full_name,email) VALUES(f,'Suite regression fixture','suite-regression@example.invalid') RETURNING id INTO c;
 SELECT id INTO mt FROM public.matter_types WHERE firm_id=f AND key='i485';
 INSERT INTO public.matters(tenant_id,client_id,title,case_type,matter_type_id) VALUES(f,c,'Suite regression fixture','GREEN_CARD',mt) RETURNING id INTO m;
 IF (SELECT count(*) FROM public.document_requirements WHERE matter_id=m)<>3 THEN RAISE EXCEPTION 'I-485 must create three configured requests'; END IF;
 IF (SELECT count(*) FROM public.client_tasks WHERE matter_id=m AND type='upload')<>3 THEN RAISE EXCEPTION 'I-485 requests must create client To-Dos'; END IF;
 IF (SELECT count(*) FROM public.tasks WHERE matter_id=m)<>1 THEN RAISE EXCEPTION 'I-485 must create staff review task'; END IF;
 IF (SELECT firm_id FROM public.matters WHERE id=m)<>f THEN RAISE EXCEPTION 'Legacy tenant mapping failed'; END IF;
 INSERT INTO public.documents(tenant_id,client_id,matter_id,document_type,file_name,file_url) VALUES(f,c,m,'OTHER','test.txt','test.txt') RETURNING id INTO doc;
 INSERT INTO public.trust_accounts(firm_id,bank,last4) VALUES(f,'Regression fixture','0000') RETURNING id INTO account;
 INSERT INTO public.trust_transactions(firm_id,account_id,matter_id,client_id,type,amount_cents,reference_doc,created_by) VALUES(f,account,m,c,'deposit',10000,doc,'00000000-0000-0000-0000-000000000099');
 BEGIN
  INSERT INTO public.trust_transactions(firm_id,account_id,matter_id,client_id,type,amount_cents,reference_doc,created_by) VALUES(f,account,m,c,'disbursement',10001,doc,'00000000-0000-0000-0000-000000000099');
 EXCEPTION WHEN raise_exception THEN blocked:=SQLERRM='Client trust ledger cannot go negative'; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Negative client trust balance was not blocked'; END IF;
 IF has_function_privilege('authenticated','public.record_verified_invoice_payment(text,uuid,uuid,text,text,bigint,text)','EXECUTE') THEN RAISE EXCEPTION 'Client must not confirm payment'; END IF;
 RAISE NOTICE 'PASS: configured I-485 workflow, firm mapping, negative trust protection, payment confirmation privilege';
END $$;
ROLLBACK;