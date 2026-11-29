import React__default from 'react';
import PropTypes from 'prop-types';

const Badge = ({
  label,
  size = 'md'
}) => /*#__PURE__*/React__default.createElement("span", { "data-size": size }, label);
Badge.propTypes = {
  label: PropTypes.string.isRequired,
  size: PropTypes.string
};

export default Badge;
