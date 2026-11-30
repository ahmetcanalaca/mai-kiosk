const { app } = require('@azure/functions');
const { ManagedIdentityCredential } = require('@azure/identity');
const { BlobServiceClient } = require('@azure/storage-blob');
const { storageSettings, registerPhotoShare } = require('./photo-share');

let container;
function photos() {
  if (!container) {
    const settings = storageSettings(process.env);
    container = new BlobServiceClient(settings.url, new ManagedIdentityCredential()).getContainerClient(settings.container);
  }
  return container;
}

registerPhotoShare(app, photos);
