import { mountUploadConvertPage } from './features/upload/UploadConvertPage';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Missing #app element');
}

mountUploadConvertPage(root, { baseUrl: '' });
