DO $$ 
DECLARE 
  func text; 
BEGIN 
  FOR func IN 
    SELECT oid::regprocedure::text 
    FROM pg_proc 
    WHERE proname LIKE 'admin_%' 
  LOOP 
    EXECUTE 'GRANT EXECUTE ON FUNCTION ' || func || ' TO service_role'; 
  END LOOP; 
END $$;
