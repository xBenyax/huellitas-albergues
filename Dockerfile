# Render no trae PHP nativo: se usa una imagen oficial de PHP + Apache
FROM php:8.2-apache
RUN docker-php-ext-install pdo pdo_mysql
COPY . /var/www/html/
EXPOSE 80
