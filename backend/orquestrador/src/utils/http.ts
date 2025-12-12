import axios from 'axios';

export const http = axios.create({
  timeout: 30000,
});

export async function get<T = any>(url: string, headers?: Record<string,string>) {
  const res = await http.get<T>(url, { headers });
  return res.data;
}

export async function post<T = any>(url: string, body?: any, headers?: Record<string,string>) {
  const res = await http.post<T>(url, body, { headers });
  return res.data;
}
