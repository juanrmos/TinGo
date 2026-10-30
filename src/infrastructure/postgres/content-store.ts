import { ContentError, type ContentFailure, type ContentRequest, type ContentStore } from '../../application/catalog/content-service.ts';
import type { PostgresDatabase } from './database.ts';

const failures=new Set<ContentFailure>(['invalid_input','session_required','password_change_required','reauthentication_required',
  'forbidden','not_found','conflict','stale_public_base','invalid_owner','empty_request','blocked_request',
  'invalid_publication','category_in_use','logical_id_conflict','public_id_conflict']);
export function createPostgresContentStore(database: PostgresDatabase): ContentStore {
  const call=async (sql: string,values: unknown[]): Promise<ContentRequest> => {
    try {
      const row=(await database.query(sql,values)).rows[0];
      if (!row?.result) throw new Error('Content transaction returned no result');
      return row.result as ContentRequest;
    } catch (error) {
      const failure=error as { code?: string; message?: string };
      if (failure.code==='P0001' && failures.has(failure.message as ContentFailure)) throw new ContentError(failure.message as ContentFailure);
      if (['23502','23503','23505','23514','22P02','22P05','22003','22007','22008','22023'].includes(failure.code ?? '')) throw new ContentError('invalid_input');
      throw error;
    }
  };
  return {
    request:(d,id)=>call('SELECT tingo_review.read_content($1,$2) AS result',[d,id]),
    save:(d,id,v,set,title,a)=>title===undefined
      ? call('SELECT tingo_review.save_content($1,$2,$3,$4::jsonb,$5) AS result',[d,id,v,JSON.stringify(set),a])
      : call('SELECT tingo_review.save_content_titled($1,$2,$3,$4::jsonb,$5,$6) AS result',[d,id,v,JSON.stringify(set),title,a]),
    submit:(d,id,v,a)=>call('SELECT tingo_review.submit_content($1,$2,$3,$4) AS result',[d,id,v,a]),
    decide:(d,id,v,outcome,reason,note,a)=>note===null
      ? call('SELECT tingo_review.decide_content($1,$2,$3,$4,$5,$6) AS result',[d,id,v,outcome,reason,a])
      : call('SELECT tingo_review.decide_content_noted($1,$2,$3,$4,$5,$6,$7) AS result',[d,id,v,outcome,reason,note,a]),
    discard:(d,id,v,a)=>call('SELECT tingo_review.discard_content($1,$2,$3,$4) AS result',[d,id,v,a]),
  };
}
